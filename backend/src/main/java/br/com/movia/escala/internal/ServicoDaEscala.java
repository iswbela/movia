package br.com.movia.escala.internal;

import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.escala.VeiculosIndisponiveis;
import br.com.movia.escala.VeiculosIndisponiveis.Motivo;
import br.com.movia.escala.internal.CalculoDosConflitos.Conflito;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Monta a escala de um dia (015a), só leitura, numa transação somente leitura com a empresa do
 * contexto: o RLS isola as empresas. As viagens vêm de {@link ViagensDaEmpresa}, as fileiras de
 * {@link LinhasDaEmpresa}, os turnos de {@link ContratosDaEmpresa}, o "Pode dirigir" de
 * {@link DocumentosDosDonos} e os veículos que não podem rodar de cada {@link VeiculosIndisponiveis}.
 * Veículos e motoristas ativos (para "Livres") e as ausências vêm por consulta de leitura, como as
 * junções de Viagens.
 */
@Service
class ServicoDaEscala {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	record EscalaDoDia(LocalDate dia, String agora, Resumo resumo, List<Grupo> grupos, List<ConflitoDoDia> conflitos,
			Livres livres) {
	}

	record Resumo(int viagens, int concluidas, int emAndamento, int programadas, int bloqueantes) {
	}

	/** @param turnos "A 06:00–14:00 · B 14:00–22:00 · C 22:00–06:00" */
	record Grupo(String cliente, String turnos, List<Fileira> linhas) {
	}

	/** @param veiculo o veículo padrão da linha (escala padrão, 014b); nulo se não definido */
	record Fileira(UUID id, String codigo, String nome, String veiculo, List<Bloco> viagens) {
	}

	/** @param conflitos ids dos conflitos bloqueantes em que a viagem está */
	record Bloco(UUID id, String numero, String saida, String chegada, String turno, String sentido, String tipo,
			String status, int atrasoMin, String veiculo, String motorista, List<String> conflitos) {
	}

	record ViagemCitada(UUID id, String numero) {
	}

	/** @param tipo {@code VEICULO_INDISPONIVEL}, {@code MOTORISTA_NAO_PODE_DIRIGIR} ou {@code SOBREPOSICAO} */
	record ConflitoDoDia(String id, String tipo, String rotulo, String texto, List<ViagemCitada> viagens) {
	}

	record Livres(List<VeiculoLivre> veiculos, List<MotoristaLivre> motoristas, List<Ausente> foraHoje) {
	}

	/**
	 * @param situacao {@code apto} ou a do motivo ({@code parado_documento}, {@code na_oficina})
	 * @param disponivel falso quando não pode rodar: vai por último, esmaecido
	 */
	record VeiculoLivre(UUID id, String prefixo, String tipo, int lugares, int ano, String situacao, String rotulo,
			boolean disponivel) {
	}

	record MotoristaLivre(UUID id, String nome, boolean podeDirigir) {
	}

	/** @param texto "Folga", "Férias até 20/10/2026" */
	record Ausente(UUID id, String nome, String tipo, LocalDate fim, String texto) {
	}

	/** O que a Home precisa: os conflitos e as viagens de D. */
	record Calculo(List<ViagensDaEmpresa.Resumo> viagens, List<Conflito> conflitos) {
	}

	private record Veiculo(UUID id, String prefixo, String tipo, int lugares, int ano, boolean ativo) {
	}

	private record Motorista(UUID id, String nome) {
	}

	private record Ausencia(UUID motoristaId, String tipo, LocalDate fim) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate leitura;
	private final ViagensDaEmpresa viagens;
	private final LinhasDaEmpresa linhas;
	private final ContratosDaEmpresa contratos;
	private final DocumentosDosDonos documentos;
	private final List<VeiculosIndisponiveis> indisponibilidades;

	ServicoDaEscala(JdbcClient jdbc, PlatformTransactionManager transacoes, ViagensDaEmpresa viagens,
			LinhasDaEmpresa linhas, ContratosDaEmpresa contratos, DocumentosDosDonos documentos,
			List<VeiculosIndisponiveis> indisponibilidades) {
		this.jdbc = jdbc;
		this.leitura = new TransactionTemplate(transacoes);
		this.leitura.setReadOnly(true);
		this.viagens = viagens;
		this.linhas = linhas;
		this.contratos = contratos;
		this.documentos = documentos;
		this.indisponibilidades = indisponibilidades;
	}

	/** Só os conflitos do dia, para o Início. */
	List<Conflito> conflitos(LocalDate dia) {
		return leitura.execute(s -> calcular(dia, veiculos()).conflitos());
	}

	EscalaDoDia montar(LocalDate dia, String agora) {
		return leitura.execute(s -> {
			Map<UUID, Veiculo> frota = veiculos();
			Calculo calculo = calcular(dia, frota);
			List<ViagensDaEmpresa.Resumo> doDia = calculo.viagens();

			Map<UUID, List<String>> conflitosDaViagem = new HashMap<>();
			for (Conflito c : calculo.conflitos()) {
				c.viagens().forEach(v -> conflitosDaViagem.computeIfAbsent(v.id(), k -> new ArrayList<>()).add(c.id()));
			}
			List<ConflitoDoDia> conflitos = calculo.conflitos()
				.stream()
				.map(c -> new ConflitoDoDia(c.id(), c.tipo().name(), c.rotulo(), c.texto(),
						c.viagens().stream().map(v -> new ViagemCitada(v.id(), v.numero())).toList()))
				.toList();

			Resumo resumo = new Resumo(doDia.size(), contar(doDia, "concluida"), contar(doDia, "em_andamento"),
					contar(doDia, "programada"), conflitos.size());
			return new EscalaDoDia(dia, agora, resumo, grupos(doDia, conflitosDaViagem), conflitos,
					livres(dia, doDia, frota));
		});
	}

	private Calculo calcular(LocalDate dia, Map<UUID, Veiculo> frota) {
		List<ViagensDaEmpresa.Resumo> doDia = viagens.doDia(dia);
		List<CalculoDosConflitos.Viagem> paraOCalculo = doDia.stream()
			.map(v -> new CalculoDosConflitos.Viagem(v.id(), v.numero(), v.saidaPrevista(), v.chegadaPrevista(),
					v.status(), v.tipo(), v.veiculoId(), v.veiculo(),
					v.veiculoId() == null || !frota.containsKey(v.veiculoId()) ? null
							: frota.get(v.veiculoId()).tipo(),
					v.motoristaId(), v.motorista()))
			.toList();
		Set<UUID> veiculosDasViagens = doDia.stream()
			.map(ViagensDaEmpresa.Resumo::veiculoId)
			.filter(Objects::nonNull)
			.collect(Collectors.toSet());
		Set<UUID> motoristasDasViagens = doDia.stream()
			.map(ViagensDaEmpresa.Resumo::motoristaId)
			.filter(Objects::nonNull)
			.collect(Collectors.toSet());
		Map<UUID, Motivo> indisponiveis = indisponiveis(veiculosDasViagens, dia);
		Set<UUID> naoPodem = naoPodemDirigir(motoristasDasViagens, dia);
		return new Calculo(doDia, CalculoDosConflitos.calcular(paraOCalculo, indisponiveis, naoPodem));
	}

	/** O primeiro motivo de cada veículo, na ordem das implementações. */
	private Map<UUID, Motivo> indisponiveis(Set<UUID> veiculos, LocalDate dia) {
		Map<UUID, Motivo> motivos = new HashMap<>();
		if (veiculos.isEmpty()) {
			return motivos;
		}
		for (VeiculosIndisponiveis fonte : indisponibilidades) {
			fonte.naData(veiculos, dia).forEach(motivos::putIfAbsent);
		}
		return motivos;
	}

	private Set<UUID> naoPodemDirigir(Set<UUID> motoristas, LocalDate dia) {
		Set<UUID> naoPodem = new HashSet<>();
		if (!motoristas.isEmpty()) {
			documentos.situacoes(DonoTipo.MOTORISTA, motoristas, dia).forEach((m, situacao) -> {
				if (situacao.indisponivel()) {
					naoPodem.add(m);
				}
			});
		}
		return naoPodem;
	}

	/** Um grupo por cliente, na ordem do código das linhas; uma fileira por linha, com as viagens dela. */
	private List<Grupo> grupos(List<ViagensDaEmpresa.Resumo> doDia, Map<UUID, List<String>> conflitosDaViagem) {
		Map<UUID, List<ViagensDaEmpresa.Resumo>> porLinha = doDia.stream()
			.collect(Collectors.groupingBy(ViagensDaEmpresa.Resumo::linhaId, LinkedHashMap::new, Collectors.toList()));
		Map<String, List<LinhasDaEmpresa.Resumo>> porCliente = new LinkedHashMap<>();
		linhas.listar(null)
			.stream()
			.sorted(Comparator.comparing(LinhasDaEmpresa.Resumo::codigo))
			.forEach(l -> porCliente.computeIfAbsent(l.cliente(), k -> new ArrayList<>()).add(l));
		Map<UUID, String> turnosDoContrato = new HashMap<>();

		List<Grupo> grupos = new ArrayList<>();
		porCliente.forEach((cliente, linhasDoCliente) -> {
			Set<String> turnos = new LinkedHashSet<>();
			linhasDoCliente.forEach(l -> turnos.add(turnosDoContrato.computeIfAbsent(l.contratoId(), this::turnos)));
			List<Fileira> fileiras = linhasDoCliente.stream()
				.map(l -> new Fileira(l.id(), l.codigo(), l.nome(), veiculoPadrao(l.id()),
						porLinha.getOrDefault(l.id(), List.of())
							.stream()
							.map(v -> bloco(v, conflitosDaViagem.getOrDefault(v.id(), List.of())))
							.toList()))
				.toList();
			grupos.add(new Grupo(cliente,
					turnos.stream().filter(t -> !t.isEmpty()).collect(Collectors.joining(" · ")), fileiras));
		});
		return grupos;
	}

	private String turnos(UUID contrato) {
		return contratos.buscar(contrato)
			.map(c -> c.turnos()
				.stream()
				.map(t -> t.codigo() + " " + t.inicio() + "–" + t.fim())
				.collect(Collectors.joining(" · ")))
			.orElse("");
	}

	private String veiculoPadrao(UUID linha) {
		return linhas.buscar(linha)
			.flatMap(l -> l.escalaPadrao()
				.stream()
				.map(LinhasDaEmpresa.EscalaDoTurno::veiculo)
				.filter(Objects::nonNull)
				.findFirst())
			.orElse(null);
	}

	private static Bloco bloco(ViagensDaEmpresa.Resumo v, List<String> conflitos) {
		return new Bloco(v.id(), v.numero(), v.saidaPrevista(), v.chegadaPrevista(), v.turno(), v.sentido(), v.tipo(),
				v.status(), v.atrasoMin(), v.veiculo(), v.motorista(), conflitos);
	}

	/**
	 * RN-5: ativos sem viagem programada ou em andamento em D. O veículo que não pode rodar vai por
	 * último; o motorista com ausência em D vai para "Fora hoje".
	 */
	private Livres livres(LocalDate dia, List<ViagensDaEmpresa.Resumo> doDia, Map<UUID, Veiculo> frota) {
		List<ViagensDaEmpresa.Resumo> ativas = doDia.stream()
			.filter(v -> "programada".equals(v.status()) || "em_andamento".equals(v.status()))
			.toList();
		Set<UUID> veiculosOcupados = ativas.stream()
			.map(ViagensDaEmpresa.Resumo::veiculoId)
			.filter(Objects::nonNull)
			.collect(Collectors.toSet());
		Set<UUID> motoristasOcupados = ativas.stream()
			.map(ViagensDaEmpresa.Resumo::motoristaId)
			.filter(Objects::nonNull)
			.collect(Collectors.toSet());

		List<Veiculo> veiculosLivres = frota.values()
			.stream()
			.filter(Veiculo::ativo)
			.filter(v -> !veiculosOcupados.contains(v.id()))
			.toList();
		Map<UUID, Motivo> motivos = indisponiveis(
				veiculosLivres.stream().map(Veiculo::id).collect(Collectors.toSet()), dia);
		List<VeiculoLivre> veiculos = veiculosLivres.stream()
			.map(v -> {
				Motivo m = motivos.get(v.id());
				return new VeiculoLivre(v.id(), v.prefixo(), v.tipo(), v.lugares(), v.ano(),
						m == null ? "apto" : m.situacao(), m == null ? "Apto" : m.rotulo(), m == null);
			})
			.sorted(Comparator.comparing((VeiculoLivre v) -> !v.disponivel()).thenComparing(VeiculoLivre::prefixo))
			.toList();

		List<Motorista> ativos = jdbc.sql("select id, nome from movia.motorista where ativo order by nome")
			.query((rs, i) -> new Motorista(rs.getObject("id", UUID.class), rs.getString("nome")))
			.list();
		Map<UUID, Ausencia> ausencias = new HashMap<>();
		jdbc.sql("""
				select motorista_id, tipo, fim from movia.ausencia_motorista
				 where inicio <= ? and fim >= ? order by inicio""")
			.param(dia)
			.param(dia)
			.query((rs, i) -> new Ausencia(rs.getObject("motorista_id", UUID.class), rs.getString("tipo"),
					rs.getObject("fim", LocalDate.class)))
			.list()
			.forEach(a -> ausencias.putIfAbsent(a.motoristaId(), a));

		List<Motorista> semViagem = ativos.stream()
			.filter(m -> !motoristasOcupados.contains(m.id()) && !ausencias.containsKey(m.id()))
			.toList();
		Set<UUID> naoPodem = naoPodemDirigir(semViagem.stream().map(Motorista::id).collect(Collectors.toSet()), dia);
		List<MotoristaLivre> motoristas = semViagem.stream()
			.map(m -> new MotoristaLivre(m.id(), m.nome(), !naoPodem.contains(m.id())))
			.sorted(Comparator.comparing((MotoristaLivre m) -> !m.podeDirigir()))
			.toList();

		List<Ausente> foraHoje = ativos.stream()
			.filter(m -> ausencias.containsKey(m.id()))
			.map(m -> {
				Ausencia a = ausencias.get(m.id());
				String nome = "ferias".equals(a.tipo()) ? "Férias" : "Folga";
				String texto = a.fim().equals(dia) ? nome : nome + " até " + a.fim().format(DATA);
				return new Ausente(m.id(), m.nome(), a.tipo(), a.fim(), texto);
			})
			.sorted(Comparator.comparing((Ausente a) -> "ferias".equals(a.tipo())))
			.toList();
		return new Livres(veiculos, motoristas, foraHoje);
	}

	private Map<UUID, Veiculo> veiculos() {
		Map<UUID, Veiculo> frota = new LinkedHashMap<>();
		jdbc.sql("select id, prefixo, tipo, lugares, ano, ativo from movia.veiculo order by prefixo")
			.query((rs, i) -> new Veiculo(rs.getObject("id", UUID.class), rs.getString("prefixo"), rs.getString("tipo"),
					rs.getInt("lugares"), rs.getInt("ano"), rs.getBoolean("ativo")))
			.list()
			.forEach(v -> frota.put(v.id(), v));
		return frota;
	}

	private static int contar(List<ViagensDaEmpresa.Resumo> viagens, String status) {
		return (int) viagens.stream().filter(v -> status.equals(v.status())).count();
	}

}
