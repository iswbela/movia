package br.com.movia.motoristas.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.motoristas.AusenciasDosMotoristas;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Folgas, férias e afastamentos na ficha do motorista (demanda 034): registrar, editar e cancelar com as
 * regras da RN-2 a RN-8, o aviso das viagens no período (RN-12) e o histórico no motorista (RN-16), na
 * mesma transação. Nada se apaga: a ausência cancelada fica na lista e não conta em nenhuma regra. A
 * situação (em curso, marcada, encerrada, cancelada) é calculada na leitura pelo dia de hoje em São Paulo.
 * O isolamento vem do banco (RLS): motorista ou ausência de outra empresa simplesmente não é encontrado.
 */
@Service
class ServicoDeAusencias implements AusenciasDosMotoristas {

	static final String ACAO_REGISTRADA = "ausencia_registrada";
	static final String ACAO_ALTERADA = "ausencia_alterada";
	static final String ACAO_CANCELADA = "ausencia_cancelada";
	static final String ALTERADA_POR_OUTRA_PESSOA = "Esta ausência foi alterada por outra pessoa. Atualize e tente de novo.";

	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final DateTimeFormatter DIA_E_MES = DateTimeFormatter.ofPattern("dd/MM");
	/** RN-2 [HIPÓTESE nos limites]. */
	private static final int MAXIMO_DE_DIAS = 366;
	private static final int DIAS_NO_PASSADO = 30;
	private static final int TEXTO_MAXIMO = 200;
	private static final int TEXTO_MINIMO = 3;
	/** RN-12: até 5 viagens no aviso; depois, "e mais N". */
	private static final int VIAGENS_NO_AVISO = 5;
	private static final List<String> TIPOS = List.of("folga", "ferias", "afastamento");

	enum Situacao {
		EM_CURSO, MARCADA, ENCERRADA, CANCELADA
	}

	/**
	 * Uma linha da aba Ausências (RN-13).
	 * @param dias do período, contando o início e o fim
	 * @param registradaPor o nome de quem registrou, ou "Sistema" (as da massa)
	 * @param cancelamento quem, quando e por quê; nulo na que não foi cancelada
	 * @param versao a que a tela mostra: editar e cancelar a mandam de volta (RN-8)
	 */
	record Linha(UUID id, String tipo, String rotulo, LocalDate inicio, LocalDate fim, int dias, String observacao,
			Situacao situacao, String registradaPor, LocalDate registradaEm, Cancelamento cancelamento, int versao) {
	}

	record Cancelamento(String por, LocalDate em, String motivo) {
	}

	/** O que o painel envia. Datas aaaa-mm-dd. */
	record Pedido(String tipo, String inicio, String fim, String observacao) {
	}

	/** Uma viagem programada do motorista no período (RN-12). @param saida "07:05" */
	record ViagemNoPeriodo(UUID id, String numero, LocalDate data, String saida) {
	}

	/** @param texto o aviso pronto, ou nulo sem viagens */
	record Aviso(List<ViagemNoPeriodo> viagens, String texto) {
	}

	/** O chip do alto da ficha (RN-14). @param texto "Folga hoje", "Férias até 20/10/2026" */
	record DeHoje(String tipo, LocalDate fim, String texto) {
	}

	private record Gravada(UUID id, UUID motoristaId, String tipo, LocalDate inicio, LocalDate fim, String observacao,
			String registradaPor, LocalDate registradaEm, OffsetDateTime canceladaEm, String canceladaPor,
			String motivoCancelamento, int versao) {

		boolean cancelada() {
			return canceladaEm != null;
		}

	}

	private record Normalizado(String tipo, LocalDate inicio, LocalDate fim, String observacao) {
	}

	private record DoMotorista(String nome, boolean ativo) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final RegistroDeHistorico registro;
	private final ViagensDaEmpresa viagens;
	private final Clock relogio;

	ServicoDeAusencias(JdbcClient jdbc, TransactionTemplate transacao, RegistroDeHistorico registro,
			ViagensDaEmpresa viagens, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.registro = registro;
		this.viagens = viagens;
		this.relogio = relogio.orElse(Clock.system(ServicoDeMotoristas.FUSO));
	}

	// --- leitura ---

	@Override
	public Map<UUID, Ausencia> naData(LocalDate dia) {
		Map<UUID, Ausencia> ausencias = new LinkedHashMap<>();
		jdbc.sql("""
				select id, motorista_id, tipo, inicio, fim from movia.ausencia_motorista
				 where cancelada_em is null and inicio <= ? and fim >= ? order by inicio, criado_em""")
			.param(dia)
			.param(dia)
			.query((rs, i) -> new Ausencia(rs.getObject("id", UUID.class), rs.getObject("motorista_id", UUID.class),
					rs.getString("tipo"), rs.getObject("inicio", LocalDate.class), rs.getObject("fim", LocalDate.class)))
			.list()
			.forEach(a -> ausencias.putIfAbsent(a.motoristaId(), a));
		return ausencias;
	}

	/**
	 * As ausências do motorista (RN-13): primeiro as em curso e as marcadas, da mais próxima para a mais
	 * distante; depois as anteriores (encerradas e canceladas), da mais recente para a mais antiga.
	 */
	List<Linha> listar(UUID motorista) {
		return transacao.execute(s -> {
			motorista(motorista);
			LocalDate hoje = hoje();
			List<Linha> linhas = gravadas(motorista).stream().map(g -> linha(g, hoje)).toList();
			List<Linha> ordem = new ArrayList<>();
			linhas.stream()
				.filter(l -> l.situacao() == Situacao.EM_CURSO || l.situacao() == Situacao.MARCADA)
				.sorted(Comparator.comparing(Linha::inicio))
				.forEach(ordem::add);
			linhas.stream()
				.filter(l -> l.situacao() == Situacao.ENCERRADA || l.situacao() == Situacao.CANCELADA)
				.sorted(Comparator.comparing(Linha::inicio).reversed())
				.forEach(ordem::add);
			return List.copyOf(ordem);
		});
	}

	/** O chip "Folga hoje" / "Férias até 20/10/2026" da ficha (RN-14); nulo sem ausência hoje. */
	DeHoje deHoje(UUID motorista) {
		return transacao.execute(s -> {
			LocalDate hoje = hoje();
			return jdbc.sql("""
					select tipo, fim from movia.ausencia_motorista
					 where motorista_id = ? and cancelada_em is null and inicio <= ? and fim >= ?
					 order by inicio limit 1""")
				.param(motorista)
				.param(hoje)
				.param(hoje)
				.query((rs, i) -> {
					String tipo = rs.getString("tipo");
					LocalDate fim = rs.getObject("fim", LocalDate.class);
					String rotulo = Ausencia.rotulo(tipo);
					return new DeHoje(tipo, fim, fim.equals(hoje) ? rotulo + " hoje" : rotulo + " até " + fim.format(DATA));
				})
				.optional()
				.orElse(null);
		});
	}

	/**
	 * RN-12: as viagens programadas do motorista no período, em qualquer data, para o painel avisar antes de
	 * gravar. Período inválido ou maior que o permitido não tem aviso (a gravação recusa com a mensagem).
	 */
	Aviso aviso(UUID motorista, String inicioInformado, String fimInformado) {
		return transacao.execute(s -> {
			DoMotorista m = motorista(motorista);
			LocalDate inicio = data(inicioInformado);
			LocalDate fim = data(fimInformado);
			if (inicio == null || fim == null || fim.isBefore(inicio)
					|| ChronoUnit.DAYS.between(inicio, fim) + 1 > MAXIMO_DE_DIAS) {
				return new Aviso(List.of(), null);
			}
			List<ViagemNoPeriodo> doMotorista = viagens.doPeriodo(inicio, fim)
				.stream()
				.filter(v -> motorista.equals(v.motoristaId()))
				.filter(v -> "programada".equals(v.status()))
				.map(v -> new ViagemNoPeriodo(v.id(), v.numero(), v.data(), v.saidaPrevista()))
				.toList();
			return new Aviso(doMotorista, textoDoAviso(m.nome(), doMotorista));
		});
	}

	// --- gravação ---

	Linha registrar(UUID motorista, Pedido pedido) {
		LocalDate hoje = hoje();
		Normalizado n = validar(pedido, hoje, null);
		return transacao.execute(s -> {
			travar(motorista);
			DoMotorista m = motorista(motorista);
			if (!m.ativo()) {
				throw ProblemaDosMotoristas.invalido("Este motorista está desativado.");
			}
			conferirSobreposicao(motorista, n, null);
			UUID id = UUID.randomUUID();
			UsuarioLogado quem = UsuarioLogado.atual().orElse(null);
			jdbc.sql("""
					insert into movia.ausencia_motorista (id, empresa_id, motorista_id, tipo, inicio, fim, observacao,
					    criado_em, registrada_por_id, registrada_por_nome)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
				.param(id)
				.param(EmpresaContexto.atual().orElseThrow())
				.param(motorista)
				.param(n.tipo())
				.param(n.inicio())
				.param(n.fim())
				.param(n.observacao())
				.param(OffsetDateTime.now(relogio))
				.param(quem == null ? null : quem.usuarioId())
				.param(quem == null ? "Sistema" : quem.nome())
				.update();
			registro.registrar(ServicoDeMotoristas.ENTIDADE, motorista, Operacao.ALTERACAO, List.of(),
					Map.of("acao", ACAO_REGISTRADA, "resumo",
							"Registrou " + nomeDoTipo(n.tipo()) + ": " + periodo(n.inicio(), n.fim())));
			return linha(gravada(motorista, id), hoje);
		});
	}

	/**
	 * RN-6: a marcada muda tudo; a em curso, só o fim (nunca antes de hoje) e o motivo ou observação. Sem
	 * mudança, nada é gravado nem entra no histórico.
	 */
	Linha editar(UUID motorista, UUID ausencia, Integer versao, Pedido pedido) {
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			travar(motorista);
			motorista(motorista);
			Gravada g = gravadaParaAlterar(motorista, ausencia, versao, hoje);
			boolean emCurso = !g.inicio().isAfter(hoje);
			Normalizado n = validar(pedido, hoje, emCurso ? g : null);
			if (emCurso) {
				if (!g.tipo().equals(n.tipo()) || !g.inicio().equals(n.inicio())) {
					throw ProblemaDosMotoristas
						.invalido("Com a ausência em curso, só o fim e o motivo ou observação podem mudar.");
				}
				if (n.fim().isBefore(hoje)) {
					throw ProblemaDosMotoristas.invalido("fim", "O fim não pode ser antes de hoje.");
				}
			}
			conferirSobreposicao(motorista, n, ausencia);

			List<Alteracao> alteracoes = new ArrayList<>();
			mudou(alteracoes, "tipo", Ausencia.rotulo(g.tipo()), Ausencia.rotulo(n.tipo()));
			mudou(alteracoes, "inicio", g.inicio().format(DATA), n.inicio().format(DATA));
			mudou(alteracoes, "fim", g.fim().format(DATA), n.fim().format(DATA));
			mudou(alteracoes, "observacao", g.observacao(), n.observacao());
			if (alteracoes.isEmpty()) {
				return linha(g, hoje);
			}
			jdbc.sql("""
					update movia.ausencia_motorista set tipo = ?, inicio = ?, fim = ?, observacao = ?, versao = versao + 1
					 where id = ?""")
				.param(n.tipo())
				.param(n.inicio())
				.param(n.fim())
				.param(n.observacao())
				.param(ausencia)
				.update();
			registro.registrar(ServicoDeMotoristas.ENTIDADE, motorista, Operacao.ALTERACAO, alteracoes,
					Map.of("acao", ACAO_ALTERADA, "resumo",
							"Alterou " + comArtigo(g.tipo()) + " de " + periodo(g.inicio(), g.fim())));
			return linha(gravada(motorista, ausencia), hoje);
		});
	}

	/** RN-7: só a marcada ou em curso, com o motivo de 3 a 200 caracteres; a ausência fica, cancelada. */
	Linha cancelar(UUID motorista, UUID ausencia, Integer versao, String motivoInformado) {
		String motivo = Auditoria.exigirMotivo(motivoInformado);
		if (motivo.length() < TEXTO_MINIMO) {
			throw ProblemaDosMotoristas.invalido("motivo", "O motivo precisa ter pelo menos 3 caracteres.");
		}
		if (motivo.length() > TEXTO_MAXIMO) {
			throw ProblemaDosMotoristas.invalido("motivo", "Use até 200 caracteres.");
		}
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			travar(motorista);
			motorista(motorista);
			Gravada g = gravadaParaAlterar(motorista, ausencia, versao, hoje);
			UsuarioLogado quem = UsuarioLogado.atual().orElse(null);
			jdbc.sql("""
					update movia.ausencia_motorista set cancelada_em = ?, cancelada_por_id = ?, cancelada_por_nome = ?,
					       motivo_cancelamento = ?, versao = versao + 1
					 where id = ?""")
				.param(OffsetDateTime.now(relogio))
				.param(quem == null ? null : quem.usuarioId())
				.param(quem == null ? "Sistema" : quem.nome())
				.param(motivo)
				.param(ausencia)
				.update();
			registro.registrar(ServicoDeMotoristas.ENTIDADE, motorista, Operacao.CANCELAMENTO, List.of(),
					Map.of("acao", ACAO_CANCELADA, "resumo",
							"Cancelou " + comArtigo(g.tipo()) + " de " + periodo(g.inicio(), g.fim())),
					motivo);
			return linha(gravada(motorista, ausencia), hoje);
		});
	}

	// --- regras ---

	/**
	 * RN-2. Na ausência em curso ({@code emCurso} não nulo), o início não muda e não passa pela regra dos 30
	 * dias.
	 */
	private static Normalizado validar(Pedido p, LocalDate hoje, Gravada emCurso) {
		if (p == null) {
			throw ProblemaDosMotoristas.invalido("tipo", "Escolha o tipo.");
		}
		String tipo = p.tipo() == null ? "" : p.tipo().strip();
		if (!TIPOS.contains(tipo)) {
			throw ProblemaDosMotoristas.invalido("tipo", "Escolha o tipo.");
		}
		LocalDate inicio = obrigatoria(p.inicio(), "inicio", "Informe o início.");
		LocalDate fim = obrigatoria(p.fim(), "fim", "Informe o fim.");
		if (fim.isBefore(inicio)) {
			throw ProblemaDosMotoristas.invalido("fim", "O fim não pode ser antes do início.");
		}
		if (ChronoUnit.DAYS.between(inicio, fim) + 1 > MAXIMO_DE_DIAS) {
			throw ProblemaDosMotoristas.invalido("fim", "O período pode ter no máximo 366 dias.");
		}
		boolean inicioMantido = emCurso != null && emCurso.inicio().equals(inicio);
		if (!inicioMantido && inicio.isBefore(hoje.minusDays(DIAS_NO_PASSADO))) {
			throw ProblemaDosMotoristas.invalido("inicio", "O início pode ser no máximo 30 dias antes de hoje.");
		}
		String observacao = p.observacao() == null || p.observacao().isBlank() ? null
				: p.observacao().strip().replaceAll("\\s+", " ");
		if (observacao != null && observacao.length() > TEXTO_MAXIMO) {
			throw ProblemaDosMotoristas.invalido("observacao", "Use até 200 caracteres.");
		}
		if ("afastamento".equals(tipo) && (observacao == null || observacao.length() < TEXTO_MINIMO)) {
			throw ProblemaDosMotoristas.invalido("observacao", "Informe o motivo do afastamento.");
		}
		return new Normalizado(tipo, inicio, fim, observacao);
	}

	/** RN-3: nenhuma outra ausência não cancelada do motorista cruza o período (o mesmo dia conta). */
	private void conferirSobreposicao(UUID motorista, Normalizado n, UUID ignorar) {
		jdbc.sql("""
				select tipo, inicio, fim from movia.ausencia_motorista
				 where motorista_id = ? and cancelada_em is null and inicio <= ? and fim >= ?
				   and id is distinct from cast(? as uuid) order by inicio limit 1""")
			.param(motorista)
			.param(n.fim())
			.param(n.inicio())
			.param(ignorar)
			.query((rs, i) -> nomeDoTipo(rs.getString("tipo")) + " "
					+ periodoNaFrase(rs.getObject("inicio", LocalDate.class), rs.getObject("fim", LocalDate.class)))
			.optional()
			.ifPresent(outra -> {
				throw ProblemaDosMotoristas.invalido("Já existe uma ausência nesse período: " + outra + ".");
			});
	}

	/** A ausência travada para editar ou cancelar: 404, 409 se cancelada, encerrada ou de outra versão (RN-6 a RN-8). */
	private Gravada gravadaParaAlterar(UUID motorista, UUID ausencia, Integer versao, LocalDate hoje) {
		Gravada g = jdbc.sql(SELECT + " where id = ? and motorista_id = ? for update")
			.param(ausencia)
			.param(motorista)
			.query(ServicoDeAusencias::gravada)
			.optional()
			.orElseThrow(ProblemaDosMotoristas::ausenciaNaoEncontrada);
		if (g.cancelada()) {
			throw ProblemaDosMotoristas.conflito("Esta ausência já foi cancelada e não pode mais ser alterada.");
		}
		if (g.fim().isBefore(hoje)) {
			throw ProblemaDosMotoristas.conflito("Esta ausência já foi encerrada e não pode mais ser alterada.");
		}
		if (versao == null || versao != g.versao()) {
			throw ProblemaDosMotoristas.conflito(ALTERADA_POR_OUTRA_PESSOA);
		}
		return g;
	}

	/** Duas gravações do mesmo motorista esperam uma a outra: a sobreposição é conferida sem corrida (RN-3). */
	private void travar(UUID motorista) {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtextextended(?, 0))) t")
			.param("ausencia-motorista:" + motorista)
			.query(Integer.class)
			.list();
	}

	private DoMotorista motorista(UUID id) {
		return jdbc.sql("select nome, ativo from movia.motorista where id = ?")
			.param(id)
			.query((rs, i) -> new DoMotorista(rs.getString("nome"), rs.getBoolean("ativo")))
			.optional()
			.orElseThrow(ProblemaDosMotoristas::naoEncontrado);
	}

	// --- leitura das linhas ---

	private static final String SELECT = """
			select id, motorista_id, tipo, inicio, fim, observacao, coalesce(registrada_por_nome, 'Sistema') as por,
			       criado_em, cancelada_em, cancelada_por_nome, motivo_cancelamento, versao
			  from movia.ausencia_motorista""";

	private List<Gravada> gravadas(UUID motorista) {
		return jdbc.sql(SELECT + " where motorista_id = ?").param(motorista).query(ServicoDeAusencias::gravada).list();
	}

	private Gravada gravada(UUID motorista, UUID id) {
		return jdbc.sql(SELECT + " where id = ? and motorista_id = ?")
			.param(id)
			.param(motorista)
			.query(ServicoDeAusencias::gravada)
			.single();
	}

	private static Gravada gravada(ResultSet rs, int linha) throws SQLException {
		return new Gravada(rs.getObject("id", UUID.class), rs.getObject("motorista_id", UUID.class),
				rs.getString("tipo"), rs.getObject("inicio", LocalDate.class), rs.getObject("fim", LocalDate.class),
				rs.getString("observacao"), rs.getString("por"), emSaoPaulo(rs.getObject("criado_em", OffsetDateTime.class)),
				rs.getObject("cancelada_em", OffsetDateTime.class), rs.getString("cancelada_por_nome"),
				rs.getString("motivo_cancelamento"), rs.getInt("versao"));
	}

	private static Linha linha(Gravada g, LocalDate hoje) {
		Situacao situacao = g.cancelada() ? Situacao.CANCELADA
				: g.fim().isBefore(hoje) ? Situacao.ENCERRADA
						: g.inicio().isAfter(hoje) ? Situacao.MARCADA : Situacao.EM_CURSO;
		Cancelamento cancelamento = g.cancelada()
				? new Cancelamento(g.canceladaPor(), emSaoPaulo(g.canceladaEm()), g.motivoCancelamento()) : null;
		return new Linha(g.id(), g.tipo(), Ausencia.rotulo(g.tipo()), g.inicio(), g.fim(),
				(int) ChronoUnit.DAYS.between(g.inicio(), g.fim()) + 1, g.observacao(), situacao, g.registradaPor(),
				g.registradaEm(), cancelamento, g.versao());
	}

	// --- textos ---

	/**
	 * "Thiago Santos está escalado em 2 viagens nesse período: 015 (06/10, 07:05) e 036 (06/10, 18:05).
	 * Depois de salvar, troque o motorista na escala do dia." Até 5 viagens; depois, "e mais N".
	 */
	static String textoDoAviso(String nome, List<ViagemNoPeriodo> viagens) {
		if (viagens.isEmpty()) {
			return null;
		}
		List<String> itens = viagens.stream()
			.limit(VIAGENS_NO_AVISO)
			.map(v -> v.numero() + " (" + v.data().format(DIA_E_MES) + ", " + v.saida() + ")")
			.toList();
		int resto = viagens.size() - itens.size();
		String lista;
		if (resto > 0) {
			lista = String.join(", ", itens) + " e mais " + resto;
		}
		else if (itens.size() == 1) {
			lista = itens.getFirst();
		}
		else {
			lista = String.join(", ", itens.subList(0, itens.size() - 1)) + " e " + itens.getLast();
		}
		String quantas = viagens.size() + (viagens.size() == 1 ? " viagem" : " viagens");
		return nome + " está escalado em " + quantas + " nesse período: " + lista
				+ ". Depois de salvar, troque o motorista na escala do dia.";
	}

	/** "folga", "férias", "afastamento". */
	static String nomeDoTipo(String tipo) {
		return Ausencia.rotulo(tipo).toLowerCase(java.util.Locale.ROOT);
	}

	/** "a folga", "as férias", "o afastamento". */
	static String comArtigo(String tipo) {
		return switch (tipo) {
			case "ferias" -> "as férias";
			case "afastamento" -> "o afastamento";
			default -> "a folga";
		};
	}

	/** "06/10/2026" (um dia só) ou "21/09/2026 a 20/10/2026". */
	static String periodo(LocalDate inicio, LocalDate fim) {
		return inicio.equals(fim) ? inicio.format(DATA) : inicio.format(DATA) + " a " + fim.format(DATA);
	}

	/** "em 06/10/2026" (um dia só) ou "de 21/09/2026 a 20/10/2026". */
	static String periodoNaFrase(LocalDate inicio, LocalDate fim) {
		return inicio.equals(fim) ? "em " + inicio.format(DATA) : "de " + periodo(inicio, fim);
	}

	private static void mudou(List<Alteracao> alteracoes, String campo, String antes, String depois) {
		if (!Objects.equals(antes, depois)) {
			alteracoes.add(new Alteracao(campo, antes, depois, false));
		}
	}

	private static LocalDate obrigatoria(String texto, String campo, String vazio) {
		if (texto == null || texto.isBlank()) {
			throw ProblemaDosMotoristas.invalido(campo, vazio);
		}
		LocalDate data = data(texto);
		if (data == null) {
			throw ProblemaDosMotoristas.invalido(campo, "Informe uma data válida (dd/mm/aaaa).");
		}
		return data;
	}

	private static LocalDate data(String texto) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		try {
			return LocalDate.parse(texto.strip());
		}
		catch (DateTimeParseException invalida) {
			return null;
		}
	}

	private static LocalDate emSaoPaulo(OffsetDateTime instante) {
		return instante == null ? null : instante.atZoneSameInstant(ServicoDeMotoristas.FUSO).toLocalDate();
	}

	private LocalDate hoje() {
		return LocalDate.ofInstant(relogio.instant(), ServicoDeMotoristas.FUSO);
	}

}
