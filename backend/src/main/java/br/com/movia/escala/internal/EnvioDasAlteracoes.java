package br.com.movia.escala.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.DadosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.escala.internal.CalculoDoEnvio.Afetado;
import br.com.movia.escala.internal.LeituraDoDia.Alteracao;
import br.com.movia.viagens.GravacaoDeViagens;
import br.com.movia.viagens.GravacaoDeViagens.Referencia;
import br.com.movia.viagens.RecusaNaViagem;

/**
 * Enviar as alterações da escala de hoje aos motoristas (demanda 015c). O Movia não envia nada: a prévia
 * traz a mensagem pronta, o telefone e o link do WhatsApp de cada motorista afetado; a pessoa envia e
 * marca como enviadas. Antes disso, uma ação da 015b pode ser desfeita. Prévia, envio e desfazer:
 * administrador, diretor e tráfego (RN-9). Roda na empresa do contexto; o RLS isola as empresas.
 */
@Service
class EnvioDasAlteracoes {

	static final String MOTIVO_DO_DESFAZER = "Desfeito na escala antes do envio";
	static final String ACAO_DESFEZ_TROCA = "desfez_troca_na_escala";
	static final String ACAO_DESFEZ_AFASTAMENTO = "desfez_afastamento";
	static final String ACAO_DO_ENVIO = "alteracoes_enviadas";
	/** A entidade do envio no histórico da empresa (RN-8). */
	static final String ENTIDADE_DO_ENVIO = "escala_envio";
	static final String NADA_A_ENVIAR = "Nenhuma alteração para enviar.";
	static final String PREVIA_MUDOU = "As alterações mudaram enquanto a prévia estava aberta. Abra a prévia de novo.";
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
	private static final Set<Perfil> ENVIAM = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.TRAFEGO);

	/**
	 * A prévia (RN-5).
	 * @param quantidade viagens alteradas mais afastamentos
	 * @param texto a mensagem completa, para colar num grupo
	 * @param alertas os conflitos que continuam pendentes
	 * @param alteracoes o que "Marcar como enviadas" marca (as alterações desta prévia)
	 */
	record Previa(int quantidade, String texto, List<Motorista> motoristas, int alertas, List<UUID> alteracoes) {
	}

	/** @param telefone "(31) 99999-9999"; @param whatsapp o link com a mensagem dele, ou nulo sem telefone */
	record Motorista(UUID id, String nome, String telefone, String whatsapp) {
	}

	/** O envio marcado (RN-6). @param hora "06:43" */
	record Enviado(int quantidade, List<String> motoristas, String hora, int alertas) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final LeituraDoDia dados;
	private final GravacaoDeViagens gravacao;
	private final RegistroDeHistorico registro;
	private final DadosDaEmpresa empresa;
	private final Clock relogio;

	EnvioDasAlteracoes(JdbcClient jdbc, PlatformTransactionManager transacoes, LeituraDoDia dados,
			GravacaoDeViagens gravacao, RegistroDeHistorico registro, DadosDaEmpresa empresa, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = new TransactionTemplate(transacoes);
		this.dados = dados;
		this.gravacao = gravacao;
		this.registro = registro;
		this.empresa = empresa;
		this.relogio = relogio.orElse(Clock.system(ServicoDaEscala.FUSO));
	}

	// --- prévia (RN-3 a RN-5) ---

	Previa previa() {
		exigirPerfil();
		return transacao.execute(s -> {
			LocalDate hoje = hoje();
			LeituraDoDia.Lido lido = dados.ler(hoje);
			CalculoDoEnvio.Mudancas mudancas = ServicoDaEscala.mudancas(lido, null);
			CalculoDoEnvio.Mensagem mensagem = mensagem(mudancas, hoje);
			return new Previa(mudancas.quantidade(), mudancas.quantidade() == 0 ? "" : mensagem.texto(),
					mensagem.motoristas()
						.stream()
						.map(a -> new Motorista(a.id(), a.nome(), a.telefone(), a.whatsapp()))
						.toList(),
					ServicoDaEscala.conflitos(lido).size(), mudancas.alteracoes());
		});
	}

	// --- marcar como enviadas (RN-6 e RN-8) ---

	/**
	 * Marca como enviadas as alterações da prévia, e só elas: as feitas depois continuam pendentes. 404 se
	 * alguma não existe (ou é de outra empresa); 409 se alguma já foi enviada ou desfeita, ou se a prévia
	 * deixou de fora uma alteração mais antiga.
	 */
	Enviado marcar(List<UUID> ids) {
		exigirPerfil();
		if (ids == null || ids.isEmpty() || ids.contains(null)) {
			throw new RecusaNaViagem(422, NADA_A_ENVIAR);
		}
		return transacao.execute(s -> {
			LocalDate hoje = hoje();
			travarAsAlteracoes(hoje);
			LeituraDoDia.Lido lido = dados.ler(hoje);
			Map<UUID, Alteracao> porId = new HashMap<>();
			lido.alteracoes().forEach(a -> porId.put(a.id(), a));
			Set<UUID> corte = new LinkedHashSet<>(ids);
			long ultima = 0;
			for (UUID id : corte) {
				Alteracao a = porId.get(id);
				if (a == null) {
					throw new RecusaNaViagem(404, "Alteração não encontrada.");
				}
				if (a.enviada()) {
					throw new RecusaNaViagem(409, "Estas alterações já foram marcadas como enviadas.");
				}
				if (a.desfeita()) {
					throw new RecusaNaViagem(409, PREVIA_MUDOU);
				}
				ultima = Math.max(ultima, a.ordem());
			}
			long ultimaDoCorte = ultima;
			if (lido.alteracoes()
				.stream()
				.anyMatch(a -> a.pendente() && !corte.contains(a.id()) && a.ordem() < ultimaDoCorte)) {
				throw new RecusaNaViagem(409, PREVIA_MUDOU);
			}

			CalculoDoEnvio.Mudancas mudancas = ServicoDaEscala.mudancas(lido, corte);
			if (mudancas.quantidade() == 0) {
				throw new RecusaNaViagem(422, NADA_A_ENVIAR);
			}
			return gravarEnvio(hoje, corte, lido, mudancas).enviado();
		});
	}

	/**
	 * O envio marcado e a mensagem dele.
	 * @param mensagem o texto e, por motorista, a linha, o telefone e o link do WhatsApp
	 */
	record EnvioGravado(Enviado enviado, CalculoDoEnvio.Mensagem mensagem) {
	}

	/**
	 * "Resolver agora" com "Avisar os motoristas" (016c, RN-5 e RN-6): marca como enviadas as alterações
	 * pendentes das viagens trocadas pela solução, na transação de quem chama, pelo mesmo registro do envio
	 * da 015c. A conta é por viagem e campo (RN-3), então só as alterações dessas viagens entram no corte;
	 * as de outras viagens continuam pendentes. Vazio quando não há o que avisar.
	 */
	Optional<EnvioGravado> marcarDasViagens(Set<UUID> viagens) {
		exigirPerfil();
		return transacao.execute(s -> {
			LocalDate hoje = hoje();
			travarAsAlteracoes(hoje);
			LeituraDoDia.Lido lido = dados.ler(hoje);
			Set<UUID> corte = new LinkedHashSet<>();
			lido.alteracoes()
				.stream()
				.filter(a -> a.pendente() && viagens.contains(a.viagemId())
						&& !CalculoDoEnvio.AFASTAMENTO.equals(a.tipo()))
				.forEach(a -> corte.add(a.id()));
			if (corte.isEmpty()) {
				return Optional.empty();
			}
			CalculoDoEnvio.Mudancas mudancas = ServicoDaEscala.mudancas(lido, corte);
			if (mudancas.quantidade() == 0) {
				return Optional.empty();
			}
			return Optional.of(gravarEnvio(hoje, corte, lido, mudancas));
		});
	}

	/** Grava o envio (RN-6 e RN-8) e marca as alterações do corte. */
	private EnvioGravado gravarEnvio(LocalDate hoje, Set<UUID> corte, LeituraDoDia.Lido lido,
			CalculoDoEnvio.Mudancas mudancas) {
		CalculoDoEnvio.Mensagem mensagem = mensagem(mudancas, hoje);
		List<String> nomes = mensagem.motoristas().stream().map(Afetado::nome).toList();
		OffsetDateTime agora = OffsetDateTime.now(relogio);
		UsuarioLogado quem = UsuarioLogado.atual().orElse(null);
		UUID envio = UUID.randomUUID();
		jdbc.sql("""
				insert into movia.escala_envio (id, empresa_id, dia, autor_id, autor_nome, enviado_em, quantidade,
				    motoristas, texto)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?)""")
			.param(envio)
			.param(EmpresaContexto.atual().orElseThrow())
			.param(hoje)
			.param(quem == null ? null : quem.usuarioId())
			.param(quem == null ? "Sistema" : quem.nome())
			.param(agora)
			.param(mudancas.quantidade())
			.param(CalculoDoEnvio.emLista(nomes))
			.param(mensagem.texto())
			.update();
		for (UUID id : corte) {
			jdbc.sql("update movia.escala_alteracao set enviada_em = ?, envio_id = ? where id = ?")
				.param(agora)
				.param(envio)
				.param(id)
				.update();
		}
		// RN-8: no histórico da empresa, sem o texto da mensagem (ele fica no registro do envio).
		Map<String, String> detalhe = new LinkedHashMap<>();
		detalhe.put("acao", ACAO_DO_ENVIO);
		detalhe.put("dia", hoje.toString());
		detalhe.put("alteracoes", String.valueOf(mudancas.quantidade()));
		detalhe.put("motoristas", CalculoDoEnvio.emLista(nomes));
		registro.registrar(ENTIDADE_DO_ENVIO, envio, Operacao.CRIACAO, List.of(), detalhe);
		return new EnvioGravado(new Enviado(mudancas.quantidade(), nomes,
				agora.atZoneSameInstant(ServicoDaEscala.FUSO).format(HORA), ServicoDaEscala.conflitos(lido).size()),
				mensagem);
	}

	// --- desfazer (RN-7) ---

	/**
	 * Volta cada viagem da ação ao valor de antes, tudo ou nada, só se todas continuam programadas e com o
	 * valor que a ação deixou (e nenhuma troca depois); o afastamento fica marcado como desfeito. Sem as
	 * regras de indisponibilidade da 015b: o conflito simplesmente volta.
	 */
	void desfazer(UUID acao) {
		desfazer(acao, MOTIVO_DO_DESFAZER);
	}

	/**
	 * Como {@link #desfazer(UUID)}, com o motivo do histórico de quem desfaz (044: "Desfeito em Alertas antes do
	 * envio"). Roda na transação de quem chama ou abre uma.
	 */
	void desfazer(UUID acao, String motivo) {
		exigirPerfil();
		transacao.executeWithoutResult(s -> {
			LocalDate hoje = hoje();
			travarAsAlteracoes(hoje);
			List<Linha> linhas = jdbc.sql("""
					select id, dia, tipo, viagem_id, antes_id, antes_rotulo, depois_id, ordem, enviada_em, desfeita_em
					  from movia.escala_alteracao where acao_id = ? order by ordem""")
				.param(acao)
				.query((rs, i) -> new Linha(rs.getObject("id", UUID.class), rs.getObject("dia", LocalDate.class),
						rs.getString("tipo"), rs.getObject("viagem_id", UUID.class), rs.getObject("antes_id", UUID.class),
						rs.getString("antes_rotulo"), rs.getObject("depois_id", UUID.class), rs.getLong("ordem"),
						rs.getObject("enviada_em") != null, rs.getObject("desfeita_em") != null))
				.list();
			if (linhas.isEmpty()) {
				throw new RecusaNaViagem(404, "Alteração não encontrada.");
			}
			if (linhas.stream().anyMatch(Linha::enviada)) {
				throw new RecusaNaViagem(409,
						"Esta alteração já foi enviada aos motoristas. Para corrigir, faça uma troca nova.");
			}
			if (linhas.stream().anyMatch(Linha::desfeita)) {
				throw new RecusaNaViagem(409, "Esta alteração já foi desfeita.");
			}
			if (linhas.stream().anyMatch(l -> !hoje.equals(l.dia()))) {
				throw new RecusaNaViagem(409, "Só dá para desfazer as alterações de hoje.");
			}

			if (CalculoDoEnvio.AFASTAMENTO.equals(linhas.getFirst().tipo())) {
				Linha l = linhas.getFirst();
				String numero = dados.ler(hoje)
					.quadro()
					.viagem(l.viagem())
					.map(CalculoDosCandidatos.ViagemDoDia::numero)
					.orElse("?");
				registro.registrar("motorista", l.antes(), Operacao.ALTERACAO, List.of(),
						Map.of("acao", ACAO_DESFEZ_AFASTAMENTO, "viagem", numero), motivo);
			}
			else {
				Map<UUID, List<Linha>> porViagem = new LinkedHashMap<>();
				linhas.forEach(l -> porViagem.computeIfAbsent(l.viagem(), k -> new ArrayList<>()).add(l));
				porViagem.forEach((viagem, daViagem) -> gravacao.alterar(viagem, Operacao.ALTERACAO, g -> {
					RecusaNaViagem mudou = new RecusaNaViagem(409,
							"Não dá para desfazer: a viagem " + g.numero() + " mudou depois.");
					if (!"programada".equals(g.status()) || !hoje.equals(g.data())) {
						throw mudou;
					}
					Map<GravacaoDeViagens.Campo, Object> campos = new LinkedHashMap<>();
					for (Linha l : daViagem) {
						boolean doVeiculo = "veiculo".equals(l.tipo());
						Referencia atual = doVeiculo ? g.veiculo() : g.motorista();
						if (!Objects.equals(atual == null ? null : atual.id(), l.depois()) || trocadaDepois(l)) {
							throw mudou;
						}
						campos.put(doVeiculo ? GravacaoDeViagens.Campo.VEICULO : GravacaoDeViagens.Campo.MOTORISTA,
								l.antes() == null ? null : new Referencia(l.antes(), l.antesRotulo()));
					}
					return new GravacaoDeViagens.Mudanca(campos, motivo, Map.of("acao", ACAO_DESFEZ_TROCA));
				}));
			}
			String quem = UsuarioLogado.atual().map(UsuarioLogado::nome).orElse("Sistema");
			OffsetDateTime agora = OffsetDateTime.now(relogio);
			for (Linha l : linhas) {
				jdbc.sql("update movia.escala_alteracao set desfeita_em = ?, desfeita_por = ? where id = ?")
					.param(agora)
					.param(quem)
					.param(l.id())
					.update();
			}
		});
	}

	private record Linha(UUID id, LocalDate dia, String tipo, UUID viagem, UUID antes, String antesRotulo,
			UUID depois, long ordem, boolean enviada, boolean desfeita) {
	}

	/** Outra alteração do mesmo campo da viagem, feita depois e não desfeita. */
	private boolean trocadaDepois(Linha l) {
		return jdbc.sql("""
				select count(*) from movia.escala_alteracao
				 where viagem_id = ? and tipo = ? and ordem > ? and desfeita_em is null""")
			.param(l.viagem())
			.param(l.tipo())
			.param(l.ordem())
			.query(Long.class)
			.single() > 0;
	}

	// --- apoio ---

	/** Envio e desfazer em fila: trava as alterações de D até o fim da transação. */
	private void travarAsAlteracoes(LocalDate dia) {
		jdbc.sql("select id from movia.escala_alteracao where dia = ? for update").param(dia).query(UUID.class).list();
	}

	CalculoDoEnvio.Mensagem mensagem(CalculoDoEnvio.Mudancas mudancas, LocalDate hoje) {
		DadosDaEmpresa.Dados daEmpresa = empresa.ler();
		return CalculoDoEnvio.mensagem(mudancas, daEmpresa.nome(), hoje, dados.telefones(), daEmpresa.telefone());
	}

	/** RN-9: o administrativo vê a situação, mas não vê a prévia nem envia nem desfaz. */
	private static void exigirPerfil() {
		Perfil perfil = UsuarioLogado.atual().map(UsuarioLogado::perfil).orElse(null);
		if (perfil == null || !ENVIAM.contains(perfil)) {
			throw new RecusaNaViagem(403, "Seu perfil não envia alterações da escala.");
		}
	}

	private LocalDate hoje() {
		return LocalDate.ofInstant(relogio.instant(), ServicoDaEscala.FUSO);
	}

}
