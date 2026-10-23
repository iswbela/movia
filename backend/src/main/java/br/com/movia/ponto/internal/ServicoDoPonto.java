package br.com.movia.ponto.internal;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.fadiga.LimitesDaFadiga;
import br.com.movia.ponto.RegrasDaJornada;
import br.com.movia.ponto.RegrasDaJornada.Regras;
import br.com.movia.ponto.internal.CalculoDoPonto.Dia;
import br.com.movia.ponto.internal.CalculoDoPonto.Viagem;
import br.com.movia.ponto.internal.LeitorDeAfd.Marcacao;

/**
 * O ponto dos motoristas (demanda 047a): a lista do mês, o espelho de um motorista e a importação do AFD (prévia e
 * gravação). Cada operação roda numa transação com a empresa do contexto; o RLS isola as empresas (RN-1), então o CPF
 * de um motorista de outra empresa não é reconhecido (CA-7). Os cálculos são feitos na leitura (RN-6).
 */
@Service
class ServicoDoPonto {

	static final ZoneId FUSO = CalculoDoPonto.FUSO;
	/** Entidade das entradas no histórico (CA-10); o registro é o id da importação. */
	static final String ENTIDADE = "ponto_importacao";
	static final int LIMITE_DO_ARQUIVO = 10 * 1024 * 1024;
	/** Dias antes e depois do mês lidos para achar as jornadas que passam da meia-noite. */
	private static final int MARGEM = 2;

	record NaoReconhecido(String cpf, int batidas) {
	}

	/**
	 * O resultado da leitura de um AFD (prévia) ou da importação.
	 * @param naoReconhecidas batidas de CPFs fora do cadastro, que não são gravadas
	 */
	record Resultado(String arquivo, int lidas, int novas, int repetidas, int naoReconhecidas,
			List<NaoReconhecido> naoReconhecidos) {
	}

	record UltimaImportacao(Instant quando, String autor, String arquivo, int lidas, int novas, int repetidas,
			List<NaoReconhecido> naoReconhecidos) {
	}

	/** As regras na tela (cartões e cabeçalhos): "Extra 50%", "Das 22:00 às 05:00, em hora reduzida de 52:30". */
	record RegrasNaTela(int jornadaDiaria, int extraUtil, int extraDomingo, String noturnoInicio, String noturnoFim,
			String horaNoturna) {
	}

	/** Uma linha da lista do mês, ou os totais do espelho. Minutos. */
	record Totais(UUID id, String nome, String cpf, int dias, int trabalhado, int extraUtil, int extraDomingo,
			int noturno, int incompletos, int foraDoPonto) {
	}

	record Mes(String mes, boolean temBatidas, UltimaImportacao ultimaImportacao, RegrasNaTela regras,
			List<Totais> motoristas) {
	}

	/** @param minuto minutos desde a meia-noite do dia do espelho (passa de 1440 depois da meia-noite) */
	record BatidaNaTela(String hora, int minuto) {
	}

	record ParNaTela(int entrada, int saida) {
	}

	record ViagemNaTela(UUID id, String numero, String linha, String saida, String chegada, int inicio, int fim,
			boolean fora) {
	}

	record DiaNaTela(LocalDate data, List<BatidaNaTela> batidas, List<ParNaTela> pares, boolean incompleto,
			Integer trabalhado, int extraUtil, int extraDomingo, int noturno, List<ViagemNaTela> viagens,
			boolean foraDoPonto) {
	}

	record Espelho(String mes, RegrasNaTela regras, Totais totais, List<DiaNaTela> dias) {
	}

	private record Motorista(UUID id, String nome, String cpf) {
	}

	private record BatidaGravada(UUID motorista, Instant quando) {
	}

	private record ViagemDoMotorista(UUID motorista, Viagem viagem) {
	}

	private final JdbcClient jdbc;
	private final RegrasDaJornada regras;
	private final LimitesDaFadiga fadiga;
	private final RegistroDeHistorico registro;
	private final TransactionTemplate transacao;

	ServicoDoPonto(JdbcClient jdbc, RegrasDaJornada regras, LimitesDaFadiga fadiga,
			RegistroDeHistorico registro, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.regras = regras;
		this.fadiga = fadiga;
		this.registro = registro;
		this.transacao = transacao;
	}

	// --- Lista do mês (CA-3) ---

	Mes mes(YearMonth mes) {
		return transacao.execute(s -> {
			Regras r = regras.ler();
			int descanso = fadiga.ler().descanso();
			LocalDate inicio = mes.atDay(1);
			LocalDate fim = mes.atEndOfMonth();
			Map<UUID, List<Instant>> batidas = batidas(null, inicio, fim);
			Map<UUID, List<Viagem>> viagens = viagens(null, inicio, fim);
			boolean temBatidas = batidas.values()
				.stream()
				.flatMap(List::stream)
				.anyMatch(b -> !CalculoDoPonto.dia(b).isBefore(inicio) && !CalculoDoPonto.dia(b).isAfter(fim));
			List<Totais> linhas = new ArrayList<>();
			if (temBatidas) {
				for (Motorista m : motoristas(null)) {
					List<Dia> dias = CalculoDoPonto.espelho(inicio, fim, batidas.getOrDefault(m.id(), List.of()),
							viagens.getOrDefault(m.id(), List.of()), r, descanso);
					if (dias.stream().anyMatch(d -> d.comBatida() || !d.viagens().isEmpty())) {
						linhas.add(totais(m, dias));
					}
				}
			}
			return new Mes(mes.toString(), temBatidas, ultimaImportacao(inicio, fim), naTela(r), linhas);
		});
	}

	// --- Espelho (CA-4, CA-5 e CA-6) ---

	Espelho espelho(UUID motoristaId, YearMonth mes) {
		return transacao.execute(s -> {
			Motorista m = motoristas(motoristaId).stream().findFirst().orElseThrow(ProblemaDoPonto::naoEncontrado);
			Regras r = regras.ler();
			LocalDate inicio = mes.atDay(1);
			LocalDate fim = mes.atEndOfMonth();
			List<Dia> dias = CalculoDoPonto.espelho(inicio, fim,
					batidas(motoristaId, inicio, fim).getOrDefault(motoristaId, List.of()),
					viagens(motoristaId, inicio, fim).getOrDefault(motoristaId, List.of()), r, fadiga.ler().descanso());
			return new Espelho(mes.toString(), naTela(r), totais(m, dias),
					dias.stream().map(ServicoDoPonto::naTela).toList());
		});
	}

	// --- Importação (CA-1, CA-2, CA-7 e CA-10) ---

	/** Lê o arquivo e conta, sem gravar nada: o que o modal mostra antes de "Importar". */
	Resultado previa(String arquivo, byte[] conteudo) {
		LeitorDeAfd.Arquivo afd = ler(conteudo);
		return transacao.execute(s -> {
			Conferencia c = conferir(afd);
			return new Resultado(arquivo, afd.marcacoes().size(), c.novas().size(), c.repetidas(),
					c.naoReconhecidas(), c.naoReconhecidos());
		});
	}

	/** Grava as batidas novas dos motoristas reconhecidos e o registro da importação, com o histórico. */
	Resultado importar(String arquivo, byte[] conteudo) {
		LeitorDeAfd.Arquivo afd = ler(conteudo);
		UsuarioLogado usuario = UsuarioLogado.atual()
			.orElseThrow(() -> new IllegalStateException("Importação do ponto sem usuário"));
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Importação do ponto sem empresa"));
		return transacao.execute(s -> {
			Conferencia c = conferir(afd);
			UUID id = UUID.randomUUID();
			LocalDate primeiro = afd.marcacoes().stream().map(x -> CalculoDoPonto.dia(x.quando())).min(LocalDate::compareTo)
				.orElse(null);
			LocalDate ultimo = afd.marcacoes().stream().map(x -> CalculoDoPonto.dia(x.quando())).max(LocalDate::compareTo)
				.orElse(null);
			String autor = usuario.adminDoSistema() ? "Equipe Movia" : usuario.nome();
			// As batidas entram primeiro (a chave estrangeira é diferida): o registro da importação nasce com as
			// contagens finais, tiradas do que o banco gravou de fato.
			int novas = 0;
			for (Nova n : c.novas()) {
				novas += jdbc.sql("""
						insert into movia.ponto_batida (id, empresa_id, motorista_id, marcada_em, relogio_serie, nsr,
						    importacao_id)
						values (?, ?, ?, ?, ?, ?, ?)
						on conflict (empresa_id, relogio_serie, nsr) do nothing""")
					.params(UUID.randomUUID(), empresa, n.motorista(), n.marcacao().quando().atOffset(ZoneOffset.UTC),
							afd.serie(), n.marcacao().nsr(), id)
					.update();
			}
			int repetidas = c.repetidas() + (c.novas().size() - novas);
			jdbc.sql("""
					insert into movia.ponto_importacao (id, empresa_id, arquivo, relogio_serie, importada_por,
					    importada_por_nome, primeiro_dia, ultimo_dia, lidas, novas, repetidas, nao_reconhecidas,
					    nao_reconhecidos)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb))""")
				.params(id, empresa, arquivo, afd.serie(), usuario.usuarioId(), autor, primeiro, ultimo,
						afd.marcacoes().size(), novas, repetidas, c.naoReconhecidas(), json(c.naoReconhecidos()))
				.update();
			Resultado resultado = new Resultado(arquivo, afd.marcacoes().size(), novas, repetidas, c.naoReconhecidas(),
					c.naoReconhecidos());
			registro.registrar(ENTIDADE, id, Operacao.CRIACAO, List.of(),
					Map.of("arquivo", arquivo, "lidas", String.valueOf(resultado.lidas()), "novas",
							String.valueOf(novas), "repetidas", String.valueOf(repetidas), "naoReconhecidas",
							String.valueOf(c.naoReconhecidas())));
			return resultado;
		});
	}

	private record Nova(UUID motorista, Marcacao marcacao) {
	}

	private record Conferencia(List<Nova> novas, int repetidas, int naoReconhecidas,
			List<NaoReconhecido> naoReconhecidos) {
	}

	/** Separa as marcações em novas, repetidas (já gravadas ou repetidas no arquivo) e não reconhecidas. */
	private Conferencia conferir(LeitorDeAfd.Arquivo afd) {
		Map<String, UUID> porCpf = new HashMap<>();
		motoristas(null).forEach(m -> porCpf.put(m.cpf(), m.id()));
		Set<Long> gravados = new HashSet<>(jdbc.sql("select nsr from movia.ponto_batida where relogio_serie = ?")
			.param(afd.serie())
			.query(Long.class)
			.list());
		List<Nova> novas = new ArrayList<>();
		int repetidas = 0;
		int naoReconhecidas = 0;
		Map<String, Integer> desconhecidos = new LinkedHashMap<>();
		for (Marcacao m : afd.marcacoes()) {
			UUID motorista = porCpf.get(m.cpf());
			if (motorista == null) {
				naoReconhecidas++;
				desconhecidos.merge(LeitorDeAfd.mascarar(m.cpf()), 1, Integer::sum);
			}
			else if (!gravados.add(m.nsr())) {
				repetidas++;
			}
			else {
				novas.add(new Nova(motorista, m));
			}
		}
		List<NaoReconhecido> lista = desconhecidos.entrySet()
			.stream()
			.map(e -> new NaoReconhecido(e.getKey(), e.getValue()))
			.toList();
		return new Conferencia(novas, repetidas, naoReconhecidas, lista);
	}

	private static LeitorDeAfd.Arquivo ler(byte[] conteudo) {
		if (conteudo == null || conteudo.length == 0) {
			throw ProblemaDoPonto.semArquivo();
		}
		if (conteudo.length > LIMITE_DO_ARQUIVO) {
			throw ProblemaDoPonto.grandeDemais();
		}
		try {
			return LeitorDeAfd.ler(conteudo);
		}
		catch (LeitorDeAfd.Invalido e) {
			throw ProblemaDoPonto.naoEAfd();
		}
	}

	// --- Leituras ---

	private List<Motorista> motoristas(UUID id) {
		String sql = "select id, nome, cpf from movia.motorista" + (id == null ? "" : " where id = :id")
				+ " order by nome";
		JdbcClient.StatementSpec spec = jdbc.sql(sql);
		if (id != null) {
			spec = spec.param("id", id);
		}
		return spec.query((rs, i) -> new Motorista(rs.getObject("id", UUID.class), rs.getString("nome"),
				rs.getString("cpf"))).list();
	}

	private Map<UUID, List<Instant>> batidas(UUID motorista, LocalDate inicio, LocalDate fim) {
		String sql = "select motorista_id, marcada_em from movia.ponto_batida where marcada_em >= :de and marcada_em < :ate"
				+ (motorista == null ? "" : " and motorista_id = :motorista") + " order by marcada_em";
		JdbcClient.StatementSpec spec = jdbc.sql(sql)
			.param("de", inicioDoDia(inicio.minusDays(MARGEM)))
			.param("ate", inicioDoDia(fim.plusDays(MARGEM + 1)));
		if (motorista != null) {
			spec = spec.param("motorista", motorista);
		}
		Map<UUID, List<Instant>> porMotorista = new HashMap<>();
		spec.query((rs, i) -> new BatidaGravada(rs.getObject("motorista_id", UUID.class),
				rs.getObject("marcada_em", OffsetDateTime.class).toInstant()))
			.list()
			.forEach(b -> porMotorista.computeIfAbsent(b.motorista(), k -> new ArrayList<>()).add(b.quando()));
		return porMotorista;
	}

	/** As viagens concluídas, com saída e chegada reais (018f), sem as excluídas (RN-7). */
	private Map<UUID, List<Viagem>> viagens(UUID motorista, LocalDate inicio, LocalDate fim) {
		String sql = """
				select v.id, v.numero, v.motorista_id, l.codigo as linha, t.codigo as turno, v.saida_real, v.chegada_real
				  from movia.viagem v
				  left join movia.linha l on l.id = v.linha_id
				  left join movia.contrato_turno t on t.id = v.turno_id
				 where v.excluida_em is null and v.status = 'concluida' and v.motorista_id is not null
				   and v.saida_real is not null and v.chegada_real is not null
				   and v.saida_real < :ate and v.chegada_real > :de""" + (motorista == null ? "" : " and v.motorista_id = :motorista");
		JdbcClient.StatementSpec spec = jdbc.sql(sql)
			.param("de", inicioDoDia(inicio.minusDays(MARGEM)))
			.param("ate", inicioDoDia(fim.plusDays(MARGEM + 1)));
		if (motorista != null) {
			spec = spec.param("motorista", motorista);
		}
		Map<UUID, List<Viagem>> porMotorista = new HashMap<>();
		spec.query((rs, i) -> {
			String linha = rs.getString("linha");
			String turno = rs.getString("turno");
			String texto = linha == null ? null : (turno == null ? linha : linha + " " + turno);
			return new ViagemDoMotorista(rs.getObject("motorista_id", UUID.class),
					new Viagem(rs.getObject("id", UUID.class), String.format("%03d", rs.getInt("numero")), texto,
							rs.getObject("saida_real", OffsetDateTime.class).toInstant(),
							rs.getObject("chegada_real", OffsetDateTime.class).toInstant()));
		}).list().forEach(v -> porMotorista.computeIfAbsent(v.motorista(), k -> new ArrayList<>()).add(v.viagem()));
		return porMotorista;
	}

	/** A importação mais recente com batidas no mês (a barra do mês). */
	private UltimaImportacao ultimaImportacao(LocalDate inicio, LocalDate fim) {
		record Linha(UUID id, Instant quando, String autor, String arquivo, int lidas, int novas, int repetidas) {
		}
		return jdbc.sql("""
				select id, importada_em, importada_por_nome, arquivo, lidas, novas, repetidas
				  from movia.ponto_importacao
				 where primeiro_dia <= :fim and ultimo_dia >= :inicio
				 order by importada_em desc
				 limit 1""")
			.param("inicio", inicio)
			.param("fim", fim)
			.query((rs, i) -> new Linha(rs.getObject("id", UUID.class),
					rs.getObject("importada_em", OffsetDateTime.class).toInstant(), rs.getString("importada_por_nome"),
					rs.getString("arquivo"), rs.getInt("lidas"), rs.getInt("novas"), rs.getInt("repetidas")))
			.optional()
			.map(l -> new UltimaImportacao(l.quando(), l.autor(), l.arquivo(), l.lidas(), l.novas(), l.repetidas(),
					naoReconhecidos(l.id())))
			.orElse(null);
	}

	private List<NaoReconhecido> naoReconhecidos(UUID importacao) {
		return jdbc.sql("""
				select x->>'cpf' as cpf, (x->>'batidas')::int as batidas
				  from movia.ponto_importacao i, jsonb_array_elements(i.nao_reconhecidos) x
				 where i.id = ?""")
			.param(importacao)
			.query((rs, i) -> new NaoReconhecido(rs.getString("cpf"), rs.getInt("batidas")))
			.list();
	}

	// --- Conversões ---

	private static Totais totais(Motorista m, List<Dia> dias) {
		int comBatida = 0;
		int trabalhado = 0;
		int extraUtil = 0;
		int extraDomingo = 0;
		int noturno = 0;
		int incompletos = 0;
		int fora = 0;
		for (Dia d : dias) {
			if (d.comBatida()) {
				comBatida++;
			}
			if (d.incompleto()) {
				incompletos++;
			}
			else if (d.trabalhado() != null) {
				trabalhado += d.trabalhado();
				extraUtil += d.extraUtil();
				extraDomingo += d.extraDomingo();
				noturno += d.noturno();
			}
			if (d.foraDoPonto()) {
				fora++;
			}
		}
		return new Totais(m.id(), m.nome(), LeitorDeAfd.mascarar(m.cpf()), comBatida, trabalhado, extraUtil,
				extraDomingo, noturno, incompletos, fora);
	}

	private static DiaNaTela naTela(Dia d) {
		Instant zero = inicioDoDia(d.data()).toInstant();
		List<BatidaNaTela> batidas = d.batidas().stream().map(b -> new BatidaNaTela(hora(b), minutos(zero, b))).toList();
		List<ParNaTela> pares = d.pares()
			.stream()
			.map(p -> new ParNaTela(minutos(zero, p.entrada()), minutos(zero, p.saida())))
			.toList();
		List<ViagemNaTela> viagens = d.viagens()
			.stream()
			.map(v -> new ViagemNaTela(v.viagem().id(), v.viagem().numero(), v.viagem().linha(), hora(v.viagem().saida()),
					hora(v.viagem().chegada()), minutos(zero, v.viagem().saida()), minutos(zero, v.viagem().chegada()),
					v.fora()))
			.toList();
		return new DiaNaTela(d.data(), batidas, pares, d.incompleto(), d.trabalhado(), d.extraUtil(), d.extraDomingo(),
				d.noturno(), viagens, d.foraDoPonto());
	}

	private static RegrasNaTela naTela(Regras r) {
		int seg = r.horaNoturna();
		return new RegrasNaTela(r.jornadaDiaria(), r.extraUtil(), r.extraDomingo(), hhmm(r.noturnoInicio()),
				hhmm(r.noturnoFim()), "%d:%02d".formatted(seg / 60, seg % 60));
	}

	private static String hhmm(int minutos) {
		return "%02d:%02d".formatted(minutos / 60, minutos % 60);
	}

	private static String hora(Instant instante) {
		return hhmm(instante.atZone(FUSO).toLocalTime().toSecondOfDay() / 60);
	}

	private static int minutos(Instant zero, Instant instante) {
		return (int) Duration.between(zero, instante).toMinutes();
	}

	private static OffsetDateTime inicioDoDia(LocalDate dia) {
		return dia.atStartOfDay(FUSO).toOffsetDateTime();
	}

	/** Os não reconhecidos em JSON; o CPF mascarado só tem dígitos, "*", "." e "-". */
	private static String json(List<NaoReconhecido> lista) {
		StringBuilder s = new StringBuilder("[");
		for (int i = 0; i < lista.size(); i++) {
			NaoReconhecido n = lista.get(i);
			if (i > 0) {
				s.append(',');
			}
			s.append("{\"cpf\":\"").append(n.cpf()).append("\",\"batidas\":").append(n.batidas()).append('}');
		}
		return s.append(']').toString();
	}

}
