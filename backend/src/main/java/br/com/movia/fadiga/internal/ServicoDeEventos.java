package br.com.movia.fadiga.internal;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.fadiga.LimitesDaFadiga;
import br.com.movia.fadiga.internal.CalculoDoDescanso.Descanso;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Os eventos de fadiga (demanda 045): a lista do período com o descanso curto calculado na leitura (RN-4 e RN-6),
 * o detalhe com a série, os vídeos e a frase "O que houve" (RN-7 e RN-8), e a mudança de situação com histórico
 * (RN-3). Cada leitura roda numa transação com a empresa do contexto; o RLS isola as empresas.
 */
@Service
class ServicoDeEventos {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** Entidade das entradas no histórico; o registro é o id do evento. */
	static final String ENTIDADE = "fadiga_evento";

	static final String TEXTO_DA_TRATATIVA = "Escreva o que foi feito com o motorista.";
	static final String TEXTO_DO_FALSO_ALARME = "Escreva por que é um falso alarme.";
	static final String TEXTO_DA_REABERTURA = "Escreva por que o evento volta para análise.";
	static final String TEXTO_LONGO = "Use até 1.000 caracteres.";
	static final String SITUACAO_INVALIDA = "Escolha Em análise, Tratado ou Falso alarme.";

	/**
	 * Uma linha da lista.
	 * @param chave única na lista: o id do evento, ou "descanso-{motorista}-{dia}"
	 * @param id do evento; nulo no descanso curto
	 * @param dia do descanso curto; nulo nos outros
	 * @param quando o evento, ou a saída da viagem que definiu o descanso
	 * @param evidencias {@code cabine}, {@code frontal}, {@code mapa}, {@code velocidade} ou {@code escala}
	 * @param resumo a frase curta da lista (045c, RN-6)
	 */
	record Item(String chave, UUID id, String tipo, String gravidade, String situacao, UUID motoristaId,
			String motorista, String veiculo, ViagemCitada viagem, Instant quando, LocalDate dia, String local,
			List<String> evidencias, String resumo) {
	}

	/** @param numero "046" */
	record ViagemCitada(UUID id, String numero, String linha, String turno, String sentido, String tipo) {
	}

	/** @param contagem por tipo, com todos os tipos (zero quando não há) */
	record Lista(LocalDate inicio, LocalDate fim, Map<String, Integer> contagem, List<Item> itens) {
	}

	/** Um ponto da série: segundos desde o início do trecho, km/h e posição (pode faltar). */
	record Ponto(double t, double v, Double lat, Double lon) {
	}

	/** @param exemplo da massa: sem arquivo, a tela desenha (RN-9) */
	record Video(UUID id, String camera, boolean exemplo, String tipo) {
	}

	/** @param texto a tratativa ou o motivo; nulo na entrada do registro e na ida para Em análise sem texto */
	record EntradaDoHistorico(Instant quando, String autor, String de, String para, String texto) {
	}

	/**
	 * @param noTrecho segundos do início do trecho até o evento; 0 sem trecho
	 * @param oQueHouve as frases da RN-8, na ordem
	 */
	record Detalhe(UUID id, String tipo, String gravidade, String situacao, int versao, UUID motoristaId,
			String motorista, String veiculo, ViagemCitada viagem, Instant quando, String local, BigDecimal latitude,
			BigDecimal longitude, Integer velocidadeKmh, Integer velocidadeFinalKmh, Integer duracaoMs,
			BigDecimal desaceleracaoG, Instant inicioDoTrecho, double noTrecho, List<Ponto> serie, List<Video> videos,
			List<String> oQueHouve, String tratativa, List<EntradaDoHistorico> historico) {
	}

	/** Uma viagem na régua do descanso, com início e fim no horário de Brasília. */
	record ViagemNaRegua(UUID id, String numero, String linha, String turno, String sentido, String tipo,
			LocalDateTime inicio, LocalDateTime fim) {
	}

	/**
	 * @param curto abaixo do mínimo
	 * @param de e {@code ate}: o descanso que definiu o valor
	 * @param reguaDe e {@code reguaAte}: as 24 horas antes da saída da viagem até a última chegada do dia
	 */
	record DetalheDoDescanso(UUID motoristaId, String motorista, LocalDate dia, int minutos, int minimo,
			boolean curto, String frase, ViagemCitada viagem, LocalDateTime de, LocalDateTime ate,
			LocalDateTime reguaDe, LocalDateTime reguaAte, List<ViagemNaRegua> viagens) {
	}

	private record Linha(UUID id, String tipo, String gravidade, String situacao, int versao, Instant quando,
			String local, UUID motoristaId, String motorista, String veiculo, ViagemCitada viagem, boolean cabine,
			boolean frontal, boolean serie, boolean posicao, Integer velocidade, Integer velocidadeFinal,
			Integer duracao, BigDecimal desaceleracao) {
	}

	private static final List<String> TIPOS = List.of("cochilo", "celular", "bocejo", "freada", "descanso");

	private final JdbcClient jdbc;
	private final ViagensDaEmpresa viagens;
	private final LimitesDaFadiga limites;
	private final ArquivosDaEmpresa arquivos;
	private final RegistroDeHistorico registro;
	private final HistoricoDeRegistros historico;
	private final TransactionTemplate transacao;

	ServicoDeEventos(JdbcClient jdbc, ViagensDaEmpresa viagens, LimitesDaFadiga limites, ArquivosDaEmpresa arquivos,
			RegistroDeHistorico registro, HistoricoDeRegistros historico, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.viagens = viagens;
		this.limites = limites;
		this.arquivos = arquivos;
		this.registro = registro;
		this.historico = historico;
		this.transacao = transacao;
	}

	// --- Lista (RN-6) ---

	/** Os eventos de {@code inicio} a {@code fim}, inclusive, do mais recente para o mais antigo. */
	Lista lista(LocalDate inicio, LocalDate fim) {
		return transacao.execute(s -> {
			List<Item> itens = new ArrayList<>();
			linhas("e.ocorrido_em >= :de and e.ocorrido_em < :ate",
					Map.of("de", inicioDoDia(inicio), "ate", inicioDoDia(fim.plusDays(1))))
				.forEach(l -> itens.add(new Item(l.id().toString(), l.id(), l.tipo(), l.gravidade(), l.situacao(),
						l.motoristaId(), l.motorista(), l.veiculo(), l.viagem(), l.quando(), null, l.local(),
						evidencias(l), resumo(l.tipo(), l.velocidade(), l.velocidadeFinal(), l.duracao(),
								l.desaceleracao()))));
			int minimo = limites.ler().descanso();
			for (Descanso d : CalculoDoDescanso.curtos(inicio, fim,
					lerViagens(inicio.minusDays(CalculoDoDescanso.DIAS_ANTES), fim), minimo)) {
				itens.add(new Item("descanso-" + d.motoristaId() + "-" + d.dia(), null, "descanso", "media", "novo",
						d.motoristaId(), d.motorista(), null, citada(d.viagem()), instante(d.viagem().inicio()),
						d.dia(), "Escala do dia", List.of("escala"), CalculoDoDescanso.resumo(d, minimo)));
			}
			itens.sort(Comparator.comparing(Item::quando).reversed());
			Map<String, Integer> contagem = new LinkedHashMap<>();
			TIPOS.forEach(t -> contagem.put(t, (int) itens.stream().filter(i -> i.tipo().equals(t)).count()));
			return new Lista(inicio, fim, contagem, itens);
		});
	}

	private static List<String> evidencias(Linha l) {
		List<String> evidencias = new ArrayList<>();
		if (l.cabine()) {
			evidencias.add("cabine");
		}
		if (l.frontal()) {
			evidencias.add("frontal");
		}
		if (l.posicao()) {
			evidencias.add("mapa");
		}
		if (l.serie()) {
			evidencias.add("velocidade");
		}
		return evidencias;
	}

	// --- Detalhe (RN-7 e RN-8) ---

	Detalhe detalhe(UUID id) {
		return transacao.execute(s -> {
			Linha l = linhas("e.id = :id", Map.of("id", id)).stream()
				.findFirst()
				.orElseThrow(() -> ProblemaDaFadiga.naoEncontrado("Evento não encontrado."));
			Map<String, Object> e = jdbc.sql("""
					select local, latitude, longitude, velocidade_kmh, velocidade_final_kmh, duracao_ms, desaceleracao_g,
					       inicio_do_trecho, tratativa
					  from movia.fadiga_evento where id = ?""").param(id).query().singleRow();
			List<Ponto> serie = jdbc.sql("""
					select (p->>'t')::float8 as t, (p->>'v')::float8 as v, (p->>'lat')::float8 as lat,
					       (p->>'lon')::float8 as lon
					  from movia.fadiga_evento e, jsonb_array_elements(e.serie) with ordinality as s(p, i)
					 where e.id = ? order by i""")
				.param(id)
				.query((rs, i) -> new Ponto(rs.getDouble("t"), rs.getDouble("v"), dobro(rs, "lat"), dobro(rs, "lon")))
				.list();
			List<Video> videos = jdbc.sql("""
					select distinct on (camera) id, camera, exemplo, tipo from movia.fadiga_video
					 where evento_id = ? order by camera, recebido_em desc""")
				.param(id)
				.query((rs, i) -> new Video(rs.getObject("id", UUID.class), rs.getString("camera"),
						rs.getBoolean("exemplo"), rs.getString("tipo")))
				.list();
			Instant inicioDoTrecho = instante(e.get("inicio_do_trecho"));
			double noTrecho = inicioDoTrecho == null ? 0
					: Duration.between(inicioDoTrecho, l.quando()).toMillis() / 1000.0;
			Integer velocidade = inteiro(e.get("velocidade_kmh"));
			Integer velocidadeFinal = inteiro(e.get("velocidade_final_kmh"));
			Integer duracao = inteiro(e.get("duracao_ms"));
			BigDecimal desaceleracao = (BigDecimal) e.get("desaceleracao_g");
			List<String> frases = new ArrayList<>();
			frases.add(frase(l.tipo(), velocidade, velocidadeFinal, duracao, desaceleracao));
			ordemNaViagem(l).ifPresent(frases::add);
			descansoAntes(l).ifPresent(frases::add);
			return new Detalhe(l.id(), l.tipo(), l.gravidade(), l.situacao(), l.versao(), l.motoristaId(),
					l.motorista(), l.veiculo(), l.viagem(), l.quando(), l.local(), (BigDecimal) e.get("latitude"),
					(BigDecimal) e.get("longitude"), velocidade, velocidadeFinal, duracao, desaceleracao,
					inicioDoTrecho, noTrecho, serie, videos, frases, (String) e.get("tratativa"),
					historicoDe(l));
		});
	}

	/**
	 * "A câmera da cabine detectou os olhos fechados por 2,4 segundos a 61 km/h."; "O ônibus foi de 58 para 6
	 * km/h em 2,1 segundos (desaceleração de 0,71 g)."
	 */
	static String frase(String tipo, Integer velocidade, Integer velocidadeFinal, Integer duracaoMs,
			BigDecimal desaceleracao) {
		String duracao = duracaoMs == null ? null : decimal(duracaoMs / 1000.0, "0.0") + " segundos";
		String a = velocidade == null ? "" : " a " + velocidade + " km/h";
		return switch (tipo) {
			case "cochilo" -> "A câmera da cabine detectou os olhos fechados" + (duracao == null ? "" : " por " + duracao)
					+ a + ".";
			case "celular" -> "A câmera da cabine identificou o celular na mão do motorista"
					+ (duracao == null ? "" : " por " + duracao) + a + ".";
			case "bocejo" -> "A câmera da cabine registrou bocejos repetidos" + (duracao == null ? "" : " em " + duracao)
					+ a + ".";
			default -> {
				StringBuilder f = new StringBuilder("O ônibus ");
				if (velocidade != null && velocidadeFinal != null) {
					f.append("foi de ").append(velocidade).append(" para ").append(velocidadeFinal).append(" km/h");
				}
				else {
					f.append("freou de repente");
				}
				if (duracao != null) {
					f.append(" em ").append(duracao);
				}
				if (desaceleracao != null) {
					f.append(" (desaceleração de ").append(decimal(desaceleracao.doubleValue(), "0.00")).append(" g)");
				}
				yield f.append('.').toString();
			}
		};
	}

	/**
	 * A frase curta da lista (045c, RN-6): "Olhos fechados por 2,4 segundos a 61 km/h."; "O ônibus foi de 58 para
	 * 6 km/h em 2,1 segundos (0,70 g)." O que falta sai da frase.
	 */
	static String resumo(String tipo, Integer velocidade, Integer velocidadeFinal, Integer duracaoMs,
			BigDecimal desaceleracao) {
		String duracao = duracaoMs == null ? null : decimal(duracaoMs / 1000.0, "0.0") + " segundos";
		String a = velocidade == null ? "" : " a " + velocidade + " km/h";
		return switch (tipo) {
			case "cochilo" -> "Olhos fechados" + (duracao == null ? "" : " por " + duracao) + a + ".";
			case "celular" -> "Celular na mão" + (duracao == null ? "" : " por " + duracao) + a + ".";
			case "bocejo" -> "Bocejos repetidos" + (duracao == null ? "" : " em " + duracao) + a + ".";
			default -> {
				StringBuilder f = new StringBuilder("O ônibus ");
				if (velocidade != null && velocidadeFinal != null) {
					f.append("foi de ").append(velocidade).append(" para ").append(velocidadeFinal).append(" km/h");
				}
				else {
					f.append("freou de repente");
				}
				if (duracao != null) {
					f.append(" em ").append(duracao);
				}
				if (desaceleracao != null) {
					f.append(" (").append(decimal(desaceleracao.doubleValue(), "0.00")).append(" g)");
				}
				yield f.append('.').toString();
			}
		};
	}

	/** "É o 2º alerta dele nesta viagem." a partir do segundo evento do motorista na mesma viagem. */
	private Optional<String> ordemNaViagem(Linha l) {
		if (l.viagem() == null || l.motoristaId() == null) {
			return Optional.empty();
		}
		int ordem = jdbc.sql("""
				select count(*) from movia.fadiga_evento
				 where viagem_id = ? and motorista_id = ? and ocorrido_em <= ?""")
			.params(l.viagem().id(), l.motoristaId(), OffsetDateTime.ofInstant(l.quando(), FUSO))
			.query(Integer.class)
			.single();
		return ordem < 2 ? Optional.empty() : Optional.of("É o " + ordem + "º alerta dele nesta viagem.");
	}

	/** "Paulo Barbosa descansou só 9:50 nas 24 horas antes desta viagem (mínimo 11:00)." */
	private Optional<String> descansoAntes(Linha l) {
		if (l.viagem() == null || l.motorista() == null) {
			return Optional.empty();
		}
		LocalDate dia = jdbc.sql("select data from movia.viagem where id = ?")
			.param(l.viagem().id())
			.query(LocalDate.class)
			.single();
		int minimo = limites.ler().descanso();
		return CalculoDoDescanso.antesDa(l.viagem().id(), lerViagens(dia.minusDays(CalculoDoDescanso.DIAS_ANTES), dia))
			.filter(minutos -> minutos < minimo)
			.map(minutos -> l.motorista() + " descansou só " + CalculoDoDescanso.horas(minutos)
					+ " nas 24 horas antes desta viagem (mínimo " + CalculoDoDescanso.horas(minimo) + ").");
	}

	private List<EntradaDoHistorico> historicoDe(Linha l) {
		List<EntradaDoHistorico> entradas = new ArrayList<>();
		historico.consultarAlteracoes(ENTIDADE, l.id(), 0, 50).itens().forEach(e -> {
			Alteracao situacao = e.alteracoes().stream().filter(a -> "situacao".equals(a.campo())).findFirst()
				.orElse(null);
			entradas.add(new EntradaDoHistorico(e.ocorridoEm(), e.autorAdminDoSistema() ? "Equipe Movia" : e.autorNome(),
					situacao == null ? null : situacao.antes(), situacao == null ? null : situacao.depois(), e.motivo()));
		});
		entradas.add(new EntradaDoHistorico(l.quando(), "freada".equals(l.tipo()) ? "Telemetria" : "Câmera da cabine",
				null, null, null));
		return entradas;
	}

	// --- Descanso curto (RN-4) ---

	DetalheDoDescanso descanso(UUID motorista, LocalDate dia) {
		return transacao.execute(s -> {
			int minimo = limites.ler().descanso();
			List<CalculoDoDescanso.Viagem> lidas = lerViagens(dia.minusDays(CalculoDoDescanso.DIAS_ANTES), dia);
			Descanso d = CalculoDoDescanso.doMotorista(motorista, dia, lidas)
				.orElseThrow(() -> ProblemaDaFadiga.naoEncontrado("Sem descanso medido para este motorista no dia."));
			LocalDateTime reguaDe = d.viagem().inicio().minusHours(24);
			LocalDateTime reguaAte = d.doDia().stream().map(CalculoDoDescanso.Viagem::fim)
				.max(Comparator.naturalOrder()).orElse(d.viagem().fim());
			List<ViagemNaRegua> regua = Stream.concat(d.nas24Horas().stream(), d.doDia().stream())
				.distinct()
				.sorted(Comparator.comparing(CalculoDoDescanso.Viagem::inicio))
				.map(v -> new ViagemNaRegua(v.id(), v.numero(), v.linha(), v.turno(), v.sentido(), v.tipo(), v.inicio(),
						v.fim()))
				.toList();
			return new DetalheDoDescanso(d.motoristaId(), d.motorista(), dia, d.minutos(), minimo, d.minutos() < minimo,
					CalculoDoDescanso.frase(d, minimo), citada(d.viagem()), d.de(), d.ate(), reguaDe, reguaAte, regua);
		});
	}

	// --- Situação (RN-3) ---

	Detalhe mudarSituacao(UUID id, String nova, String texto, int versao) {
		String limpo = texto == null || texto.isBlank() ? null : texto.strip();
		Map<String, String> erros = new LinkedHashMap<>();
		if (nova == null || !List.of("em_analise", "tratado", "falso_alarme").contains(nova)) {
			erros.put("situacao", SITUACAO_INVALIDA);
		}
		else if (limpo != null && limpo.length() > 1000) {
			erros.put("texto", TEXTO_LONGO);
		}
		if (!erros.isEmpty()) {
			throw ProblemaDaFadiga.camposInvalidos(erros);
		}
		transacao.executeWithoutResult(s -> {
			List<Map<String, Object>> linhas = jdbc.sql("select situacao, versao from movia.fadiga_evento where id = ?")
				.param(id)
				.query()
				.listOfRows();
			if (linhas.isEmpty()) {
				throw ProblemaDaFadiga.naoEncontrado("Evento não encontrado.");
			}
			String antes = (String) linhas.getFirst().get("situacao");
			if (antes.equals(nova)) {
				return;
			}
			if (limpo == null) {
				String falta = switch (nova) {
					case "tratado" -> TEXTO_DA_TRATATIVA;
					case "falso_alarme" -> TEXTO_DO_FALSO_ALARME;
					default -> "novo".equals(antes) ? null : TEXTO_DA_REABERTURA;
				};
				if (falta != null) {
					throw ProblemaDaFadiga.camposInvalidos(Map.of("texto", falta));
				}
			}
			int gravadas = jdbc.sql("""
					update movia.fadiga_evento set situacao = ?, tratativa = coalesce(?, tratativa), versao = versao + 1
					 where id = ? and versao = ?""").params(nova, "em_analise".equals(nova) ? null : limpo, id, versao)
				.update();
			if (gravadas == 0) {
				throw ProblemaDaFadiga.conflito();
			}
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
					List.of(new Alteracao("situacao", antes, nova, false)), Map.of(), limpo);
		});
		return detalhe(id);
	}

	// --- Vídeo ---

	/** O arquivo do vídeo do fornecedor, da empresa do contexto. */
	ArquivoDoVideo video(UUID evento, UUID video) {
		Map<String, Object> v = transacao.execute(s -> jdbc.sql("""
				select chave, tipo from movia.fadiga_video where id = ? and evento_id = ? and not exemplo""")
			.params(video, evento)
			.query()
			.listOfRows()
			.stream()
			.findFirst()
			.orElseThrow(() -> ProblemaDaFadiga.naoEncontrado("Vídeo não encontrado.")));
		try {
			return new ArquivoDoVideo(arquivos.ler((String) v.get("chave")), (String) v.get("tipo"));
		}
		catch (ArquivosDaEmpresa.Indisponivel erro) {
			throw ProblemaDaFadiga.armazenamentoForaDoAr();
		}
	}

	record ArquivoDoVideo(byte[] conteudo, String tipo) {
	}

	// --- apoio ---

	private List<Linha> linhas(String condicao, Map<String, Object> parametros) {
		return jdbc.sql("""
				select e.id, e.tipo, e.gravidade, e.situacao, e.versao, e.ocorrido_em, e.local, e.motorista_id,
				       m.nome as motorista, ve.prefixo, e.viagem_id, vi.numero, l.codigo as linha, t.codigo as turno,
				       vi.sentido, vi.tipo as tipo_da_viagem,
				       exists (select 1 from movia.fadiga_video f where f.evento_id = e.id and f.camera = 'cabine') as cabine,
				       exists (select 1 from movia.fadiga_video f where f.evento_id = e.id and f.camera = 'frontal') as frontal,
				       jsonb_array_length(e.serie) > 0 as serie,
				       (e.latitude is not null or jsonb_path_exists(e.serie, '$[*].lat')) as posicao,
				       e.velocidade_kmh, e.velocidade_final_kmh, e.duracao_ms, e.desaceleracao_g
				  from movia.fadiga_evento e
				  join movia.veiculo ve on ve.id = e.veiculo_id
				  left join movia.motorista m on m.id = e.motorista_id
				  left join movia.viagem vi on vi.id = e.viagem_id
				  left join movia.linha l on l.id = vi.linha_id
				  left join movia.contrato_turno t on t.id = vi.turno_id
				 where\s""" + condicao + " order by e.ocorrido_em desc")
			.params(parametros)
			.query((rs, i) -> new Linha(rs.getObject("id", UUID.class), rs.getString("tipo"), rs.getString("gravidade"),
					rs.getString("situacao"), rs.getInt("versao"), rs.getObject("ocorrido_em", OffsetDateTime.class).toInstant(),
					rs.getString("local"), rs.getObject("motorista_id", UUID.class), rs.getString("motorista"),
					rs.getString("prefixo"), viagem(rs), rs.getBoolean("cabine"), rs.getBoolean("frontal"),
					rs.getBoolean("serie"), rs.getBoolean("posicao"), inteiro(rs.getObject("velocidade_kmh")),
					inteiro(rs.getObject("velocidade_final_kmh")), inteiro(rs.getObject("duracao_ms")),
					rs.getBigDecimal("desaceleracao_g")))
			.list();
	}

	private static ViagemCitada viagem(ResultSet rs) throws SQLException {
		UUID id = rs.getObject("viagem_id", UUID.class);
		return id == null ? null : new ViagemCitada(id, String.format("%03d", rs.getInt("numero")), rs.getString("linha"),
				rs.getString("turno"), rs.getString("sentido"), rs.getString("tipo_da_viagem"));
	}

	/** O descanso curto é só de quem tem o cargo Motorista (051b, RN-1). */
	private List<CalculoDoDescanso.Viagem> lerViagens(LocalDate de, LocalDate ate) {
		Set<UUID> dirigem = new HashSet<>(
				jdbc.sql("select id from movia.motorista where movia.dirige(cargo_id)").query(UUID.class).list());
		return viagens.doPeriodo(de, ate)
			.stream()
			.filter(v -> v.motoristaId() == null || dirigem.contains(v.motoristaId()))
			.map(v -> new CalculoDoDescanso.Viagem(v.id(), v.numero(), v.data(), v.saidaPrevista(), v.chegadaPrevista(),
					v.status(), v.tipo(), v.sentido(), v.linha(), v.turno(), v.motoristaId(), v.motorista()))
			.toList();
	}

	private static ViagemCitada citada(CalculoDoDescanso.Viagem v) {
		return new ViagemCitada(v.id(), v.numero(), v.linha(), v.turno(), v.sentido(), v.tipo());
	}

	private static OffsetDateTime inicioDoDia(LocalDate dia) {
		return dia.atStartOfDay(FUSO).toOffsetDateTime();
	}

	private static Instant instante(LocalDateTime horario) {
		return horario.atZone(FUSO).toInstant();
	}

	private static Instant instante(Object valor) {
		if (valor == null) {
			return null;
		}
		if (valor instanceof OffsetDateTime o) {
			return o.toInstant();
		}
		if (valor instanceof java.sql.Timestamp t) {
			return t.toInstant();
		}
		return (Instant) valor;
	}

	private static Integer inteiro(Object valor) {
		return valor == null ? null : ((Number) valor).intValue();
	}

	private static Double dobro(ResultSet rs, String coluna) throws SQLException {
		double valor = rs.getDouble(coluna);
		return rs.wasNull() ? null : valor;
	}

	private static String decimal(double valor, String padrao) {
		return new DecimalFormat(padrao, DecimalFormatSymbols.getInstance(Locale.forLanguageTag("pt-BR"))).format(valor);
	}

}
