package br.com.movia.escala.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.escala.TrocasNaEscala;
import br.com.movia.escala.internal.CalculoDosCandidatos.Quadro;
import br.com.movia.escala.internal.CalculoDosCandidatos.ViagemDoDia;
import br.com.movia.viagens.GravacaoDeViagens;
import br.com.movia.viagens.GravacaoDeViagens.Referencia;
import br.com.movia.viagens.RecusaNaViagem;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Trocar e afastar na escala de hoje (015b). A troca confere a regra no estado lido (RN-1, RN-11, RN-2 e
 * RN-3), grava cada viagem pelo caminho das viagens ({@link GravacaoDeViagens#alterar}, que trava a linha e
 * registra no histórico) conferindo de novo RN-1 e RN-11 com a viagem travada, e registra a alteração não
 * enviada (RN-9), tudo na mesma transação: se uma viagem não pode, nenhuma muda (RN-7).
 */
@Service
class ServicoDeTrocas implements TrocasNaEscala {

	static final String ESCALA_MUDOU = "A escala mudou enquanto você decidia. Atualize e tente de novo.";
	static final String ACAO_DA_TROCA = "troca_na_escala";
	static final String ACAO_DO_AFASTAMENTO = "afastado_apos_a_chegada";
	private static final int MOTIVO_MAXIMO = 300;
	/** Quem troca, aplica a sugestão e afasta (RN-13). */
	private static final Set<Perfil> TROCAM = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.TRAFEGO);

	/** O operador escolhido não tem o cargo Motorista (051b, RN-8). */
	static final String ESCOLHA_UM_MOTORISTA = "Escolha um motorista.";

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final TransactionTemplate leitura;
	private final LeituraDoDia dados;
	private final GravacaoDeViagens gravacao;
	private final ViagensDaEmpresa viagens;
	private final RegistroDeHistorico registro;
	private final Clock relogio;

	ServicoDeTrocas(JdbcClient jdbc, PlatformTransactionManager transacoes, LeituraDoDia dados,
			GravacaoDeViagens gravacao, ViagensDaEmpresa viagens, RegistroDeHistorico registro,
			Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = new TransactionTemplate(transacoes);
		this.leitura = new TransactionTemplate(transacoes);
		this.leitura.setReadOnly(true);
		this.dados = dados;
		this.gravacao = gravacao;
		this.viagens = viagens;
		this.registro = registro;
		this.relogio = relogio.orElse(Clock.system(ServicoDaEscala.FUSO));
	}

	// --- candidatos ---

	@Override
	public List<Candidato> candidatos(Campo campo, List<UUID> ids) {
		if (ids == null || ids.isEmpty()) {
			throw new RecusaNaViagem(422, "Informe as viagens.");
		}
		return leitura.execute(s -> {
			Quadro q = dados.ler(hoje()).quadro();
			List<ViagemDoDia> alvo = new ArrayList<>();
			for (UUID id : new java.util.LinkedHashSet<>(ids)) {
				alvo.add(q.viagem(id).orElseThrow(() -> naoEDeHoje(id)));
			}
			return campo == Campo.VEICULO ? CalculoDosCandidatos.veiculos(q, alvo)
					: CalculoDosCandidatos.motoristas(q, alvo);
		});
	}

	// --- trocar ---

	@Override
	public UUID trocar(Troca troca) {
		exigirPerfil();
		if (troca == null || troca.viagens() == null || troca.viagens().isEmpty()) {
			throw new RecusaNaViagem(422, "Informe as viagens.");
		}
		if (troca.veiculo() == null && troca.motorista() == null) {
			throw new RecusaNaViagem(422, "Escolha o veículo ou o motorista.");
		}
		String motivo = troca.motivo() == null || troca.motivo().isBlank() ? null : troca.motivo().strip();
		if (motivo != null && motivo.length() > MOTIVO_MAXIMO) {
			throw new RecusaNaViagem(422, "O motivo tem no máximo 300 caracteres.");
		}
		Set<UUID> repetidas = new HashSet<>();
		for (ViagemDaTroca v : troca.viagens()) {
			if (v == null || v.id() == null || !repetidas.add(v.id())) {
				throw new RecusaNaViagem(422, "Informe cada viagem uma vez.");
			}
		}
		return transacao.execute(s -> gravarTroca(troca, motivo));
	}

	private UUID gravarTroca(Troca troca, String motivo) {
		LocalDate hoje = hoje();
		Quadro q = dados.ler(hoje).quadro();

		// RN-1 e RN-11 no estado lido.
		List<ViagemDoDia> alvo = new ArrayList<>();
		for (ViagemDaTroca pedida : troca.viagens()) {
			ViagemDoDia v = q.viagem(pedida.id()).orElseThrow(() -> naoEDeHoje(pedida.id()));
			if (!v.programada()) {
				throw naoPodeMaisSerTrocada(v.status());
			}
			if (troca.veiculo() != null && !Objects.equals(v.veiculoId(), pedida.veiculoAtual())
					|| troca.motorista() != null && !Objects.equals(v.motoristaId(), pedida.motoristaAtual())) {
				throw new RecusaNaViagem(409, ESCALA_MUDOU);
			}
			alvo.add(v);
		}
		// RN-3: as viagens do pedido entre elas.
		for (int i = 0; i < alvo.size(); i++) {
			for (int j = i + 1; j < alvo.size(); j++) {
				if (alvo.get(i).cruza(alvo.get(j))) {
					throw new RecusaNaViagem(422, "As viagens " + alvo.get(i).numero() + " e " + alvo.get(j).numero()
							+ " são no mesmo horário: " + (troca.veiculo() != null ? "o mesmo veículo" : "o mesmo motorista")
							+ " não faz as duas.");
				}
			}
		}
		// RN-2 e RN-3: o escolhido.
		Referencia veiculo = troca.veiculo() == null ? null
				: escolhido(troca.veiculo(), CalculoDosCandidatos.veiculos(q, alvo), alvo, ViagemDoDia::veiculoId,
						ViagemDoDia::veiculo, q.veiculo(troca.veiculo()).isPresent(),
						q.veiculo(troca.veiculo()).map(CalculoDosCandidatos.VeiculoDaFrota::ativo).orElse(false),
						"Veículo não encontrado.");
		if (troca.motorista() != null && q.motorista(troca.motorista()).isEmpty()
				&& dados.operadorQueNaoDirige(troca.motorista())) {
			throw new RecusaNaViagem(422, "motorista", ESCOLHA_UM_MOTORISTA);
		}
		Referencia motorista = troca.motorista() == null ? null
				: escolhido(troca.motorista(), CalculoDosCandidatos.motoristas(q, alvo), alvo,
						ViagemDoDia::motoristaId, ViagemDoDia::motorista, q.motorista(troca.motorista()).isPresent(),
						q.motorista(troca.motorista()).map(CalculoDosCandidatos.MotoristaDaEmpresa::ativo).orElse(false),
						"Motorista não encontrado.");

		UUID acao = UUID.randomUUID();
		Map<String, String> detalhe = Map.of("acao", ACAO_DA_TROCA);
		for (ViagemDaTroca pedida : troca.viagens()) {
			List<Object[]> linhas = new ArrayList<>();
			gravacao.alterar(pedida.id(), Operacao.ALTERACAO, g -> {
				// De novo com a viagem travada: outra pessoa pode ter trocado ou iniciado (RN-1, RN-11).
				if (!g.data().equals(hoje)) {
					throw new RecusaNaViagem(409, "Esta viagem não pode ser trocada na escala de hoje.");
				}
				if (!"programada".equals(g.status())) {
					throw naoPodeMaisSerTrocada(g.status());
				}
				Map<GravacaoDeViagens.Campo, Object> campos = new LinkedHashMap<>();
				if (veiculo != null) {
					if (!Objects.equals(id(g.veiculo()), pedida.veiculoAtual())) {
						throw new RecusaNaViagem(409, ESCALA_MUDOU);
					}
					campos.put(GravacaoDeViagens.Campo.VEICULO, veiculo);
					linhas.add(new Object[] { "veiculo", g.veiculo(), veiculo });
				}
				if (motorista != null) {
					if (!Objects.equals(id(g.motorista()), pedida.motoristaAtual())) {
						throw new RecusaNaViagem(409, ESCALA_MUDOU);
					}
					campos.put(GravacaoDeViagens.Campo.MOTORISTA, motorista);
					linhas.add(new Object[] { "motorista", g.motorista(), motorista });
				}
				return new GravacaoDeViagens.Mudanca(campos, motivo, detalhe);
			});
			for (Object[] l : linhas) {
				registrarAlteracao(hoje, acao, (String) l[0], pedida.id(), (Referencia) l[1], (Referencia) l[2],
						motivo);
			}
		}
		return acao;
	}

	/**
	 * O escolhido tem de existir na empresa (404), estar ativo, não ser o que já está na viagem e não estar
	 * entre os que não podem (422 com o motivo, RN-2 e RN-3). O que não atende ao contrato passa (RN-4).
	 */
	private static Referencia escolhido(UUID id, List<Candidato> candidatos, List<ViagemDoDia> alvo,
			Function<ViagemDoDia, UUID> atual, Function<ViagemDoDia, String> rotuloAtual, boolean existe,
			boolean ativo, String naoEncontrado) {
		if (!existe) {
			throw new RecusaNaViagem(404, naoEncontrado);
		}
		if (!ativo) {
			throw new RecusaNaViagem(422, "Desativado");
		}
		for (ViagemDoDia v : alvo) {
			if (id.equals(atual.apply(v))) {
				throw new RecusaNaViagem(422, rotuloAtual.apply(v) + " já está na viagem " + v.numero() + ".");
			}
		}
		Candidato c = candidatos.stream()
			.filter(x -> x.id().equals(id))
			.findFirst()
			.orElseThrow(() -> new RecusaNaViagem(404, naoEncontrado));
		if (c.grupo() == Grupo.NAO_PODE) {
			throw new RecusaNaViagem(422, c.motivo());
		}
		return new Referencia(c.id(), c.rotulo());
	}

	// --- afastar após a chegada (RN-8) ---

	/**
	 * Registra que o motorista que não pode dirigir sai da escala depois de chegar da viagem em andamento. A
	 * viagem não muda; o afastamento vai para as alterações não enviadas e para o histórico do motorista. Roda na
	 * transação de quem chama ou abre uma (044: junto com as trocas do "Afastar" de Alertas).
	 * @return o id da ação, para o "Desfazer" (015c)
	 */
	UUID afastar(UUID motoristaId, UUID viagemId) {
		exigirPerfil();
		if (motoristaId == null || viagemId == null) {
			throw new RecusaNaViagem(422, "Informe o motorista e a viagem.");
		}
		return transacao.execute(s -> {
			LocalDate hoje = hoje();
			LeituraDoDia.Lido lido = dados.ler(hoje);
			Quadro q = lido.quadro();
			ViagemDoDia v = q.viagem(viagemId).orElseThrow(() -> naoEDeHoje(viagemId));
			var motorista = q.motorista(motoristaId)
				.orElseThrow(() -> new RecusaNaViagem(404, "Motorista não encontrado."));
			if (!v.emAndamento()) {
				throw new RecusaNaViagem(409, "A viagem " + v.numero()
						+ " não está em andamento: afastar após a chegada é só para quem está dirigindo agora.");
			}
			if (!motoristaId.equals(v.motoristaId())) {
				throw new RecusaNaViagem(409, ESCALA_MUDOU);
			}
			if (!q.naoPodemDirigir().contains(motoristaId)) {
				throw new RecusaNaViagem(422, motorista.nome() + " pode dirigir: não há por que afastar.");
			}
			if (lido.afastados().getOrDefault(motoristaId, Set.of()).contains(viagemId)) {
				throw jaAfastado(motorista.nome(), v.numero());
			}
			UUID acao = UUID.randomUUID();
			try {
				registrarAlteracao(hoje, acao, "afastamento", viagemId, new Referencia(motoristaId, motorista.nome()),
						null, null);
			}
			catch (DuplicateKeyException e) {
				throw jaAfastado(motorista.nome(), v.numero());
			}
			registro.registrar("motorista", motoristaId, Operacao.ALTERACAO, List.of(),
					Map.of("acao", ACAO_DO_AFASTAMENTO, "viagem", v.numero()),
					"Afastado após a chegada da viagem " + v.numero());
			return acao;
		});
	}

	// --- apoio ---

	void registrarAlteracao(LocalDate dia, UUID acao, String tipo, UUID viagem, Referencia antes,
			Referencia depois, String motivo) {
		UsuarioLogado quem = UsuarioLogado.atual().orElse(null);
		jdbc.sql("""
				insert into movia.escala_alteracao (id, empresa_id, dia, acao_id, tipo, viagem_id, antes_id, antes_rotulo,
				    depois_id, depois_rotulo, motivo, autor_id, autor_nome, criada_em)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
			.param(UUID.randomUUID())
			.param(EmpresaContexto.atual().orElseThrow())
			.param(dia)
			.param(acao)
			.param(tipo)
			.param(viagem)
			.param(antes == null ? null : antes.id())
			.param(antes == null ? null : antes.rotulo())
			.param(depois == null ? null : depois.id())
			.param(depois == null ? null : depois.rotulo())
			.param(motivo)
			.param(quem == null ? null : quem.usuarioId())
			.param(quem == null ? "Sistema" : quem.nome())
			.param(OffsetDateTime.now(relogio))
			.update();
	}

	/** Viagem de hoje não encontrada: de outra empresa ou inexistente (404), excluída ou de outro dia (409). */
	private RecusaNaViagem naoEDeHoje(UUID id) {
		Optional<ViagensDaEmpresa.Viagem> viagem = viagens.buscar(id);
		if (viagem.isEmpty()) {
			return new RecusaNaViagem(404, "Viagem não encontrada.");
		}
		if (viagem.get().exclusao() != null) {
			return new RecusaNaViagem(409, "Esta viagem já foi excluída.");
		}
		return new RecusaNaViagem(409, "Esta viagem não pode ser trocada na escala de hoje.");
	}

	/** RN-1: "Esta viagem não pode mais ser trocada: está em andamento." */
	static RecusaNaViagem naoPodeMaisSerTrocada(String status) {
		String nome = switch (status == null ? "" : status) {
			case "em_andamento" -> "em andamento";
			case "concluida" -> "concluída";
			case "cancelada" -> "cancelada";
			case "nao_realizada" -> "não realizada";
			default -> status;
		};
		return new RecusaNaViagem(409, "Esta viagem não pode mais ser trocada: está " + nome + ".");
	}

	private static RecusaNaViagem jaAfastado(String nome, String numero) {
		return new RecusaNaViagem(409, nome + " já foi afastado após a chegada da viagem " + numero + ".");
	}

	private static UUID id(Referencia r) {
		return r == null ? null : r.id();
	}

	/** RN-13: o administrativo vê, mas não troca; manutenção, motorista e cliente nem veem. */
	private static void exigirPerfil() {
		Perfil perfil = UsuarioLogado.atual().map(UsuarioLogado::perfil).orElse(null);
		if (perfil == null || !TROCAM.contains(perfil)) {
			throw new RecusaNaViagem(403, "Seu perfil não troca a escala.");
		}
	}

	private LocalDate hoje() {
		return LocalDate.ofInstant(relogio.instant(), ServicoDaEscala.FUSO);
	}

}
