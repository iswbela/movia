package br.com.movia.relatorios.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import br.com.movia.ocorrencias.OcorrenciasDaEmpresa;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * O relatório do mês por cliente (demanda 029), calculado na leitura (RN-1). Cada API pública abre a sua
 * transação com a empresa do contexto, e o RLS isola as empresas.
 *
 * <p>Contas (RN-2): previstas são as regulares já terminadas (concluídas ou não realizadas), o que tira as
 * canceladas, as programadas e as em andamento; realizadas são as concluídas; atrasos, as concluídas acima
 * da tolerância do contrato; pontualidade, (realizadas - atrasos) / realizadas com uma casa, como na 026.
 */
@Service
class ServicoDeRelatorios {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** O grupo das falhas sem motivo na viagem (as de hoje da massa) [HIPÓTESE]. */
	static final String SEM_MOTIVO = "Sem motivo registrado";
	private static final Set<String> TERMINADAS = Set.of("concluida", "nao_realizada");

	/**
	 * @param mes "2026-09"
	 * @param mesAtual o mês de hoje: no relatório dele, "até hoje"
	 * @param clientes da maior pontualidade para a menor, pelo valor sem arredondar
	 * @param semCliente ocorrências do mês sem viagem, da mais recente para a mais antiga (RN-3)
	 * @param motivos das falhas, da maior quantidade para a menor
	 * @param extras viagens extras concluídas no mês (039, RN-5)
	 * @param veiculos veículos distintos das viagens concluídas do mês (039, RN-4)
	 * @param dias um por dia do mês; no mês atual, só até hoje (039, RN-7)
	 */
	record Relatorio(String mes, String mesAtual, Totais resumo, List<LinhaDoCliente> clientes,
			List<Ocorrencia> semCliente, List<Motivo> motivos, int extras, int veiculos, List<Dia> dias) {
	}

	/**
	 * Um dia do mês (039, RN-7), com a regra de contagem da 029 (RN-2).
	 * @param motivos das não realizadas do dia, na ordem das viagens
	 */
	record Dia(LocalDate data, int previstas, int realizadas, int naoRealizadas, int extras, List<String> motivos) {
	}

	/** @param pontualidade em %, com uma casa; nula sem viagem realizada */
	record Totais(int previstas, int realizadas, int naoRealizadas, int atrasos, BigDecimal pontualidade) {
	}

	/**
	 * @param contratos números dos contratos com viagem ou ocorrência no mês
	 * @param falhas viagens não realizadas ou atrasadas acima da tolerância, por dia
	 * @param ocorrencias da mais recente para a mais antiga
	 */
	record LinhaDoCliente(UUID clienteId, String cliente, List<String> contratos, Totais totais,
			List<Falha> falhas, List<Ocorrencia> ocorrencias) {
	}

	/** @param tipo {@code atraso} ou {@code nao_realizada} */
	record Falha(UUID viagemId, String numero, String codigo, LocalDate data, String linha, String turno,
			String sentido, String tipo, int atrasoMin, String motivo) {
	}

	record Ocorrencia(UUID id, String numero, LocalDate data, String hora, String tipo, String status) {
	}

	/** O texto do motivo como está na viagem, sem categorias. */
	record Motivo(String motivo, int atrasos, int naoRealizadas, int total) {
	}

	private final ViagensDaEmpresa viagens;
	private final OcorrenciasDaEmpresa ocorrencias;

	ServicoDeRelatorios(ViagensDaEmpresa viagens, OcorrenciasDaEmpresa ocorrencias) {
		this.viagens = viagens;
		this.ocorrencias = ocorrencias;
	}

	Relatorio doMes(YearMonth mes, LocalDate hoje) {
		LocalDate inicio = mes.atDay(1);
		LocalDate fim = mes.atEndOfMonth();
		List<ViagensDaEmpresa.Resumo> doMes = viagens.doPeriodo(inicio, fim);
		List<ViagensDaEmpresa.Resumo> contadas = doMes.stream()
			.filter(v -> "regular".equals(v.tipo()) && TERMINADAS.contains(v.status()))
			.toList();

		Map<UUID, ViagensDaEmpresa.Resumo> viagemPorId = doMes.stream()
			.collect(Collectors.toMap(ViagensDaEmpresa.Resumo::id, Function.identity()));
		Map<UUID, List<ViagensDaEmpresa.Resumo>> porCliente = new LinkedHashMap<>();
		Map<UUID, String> nomeDoCliente = new HashMap<>();
		Map<UUID, Set<String>> contratosDoCliente = new HashMap<>();
		for (ViagensDaEmpresa.Resumo v : contadas) {
			porCliente.computeIfAbsent(v.clienteId(), k -> new ArrayList<>()).add(v);
			anotar(v, nomeDoCliente, contratosDoCliente);
		}

		// RN-3: OC -> viagem -> contrato -> cliente; a viagem pode ser de outro mês ou não contar (extra).
		Map<UUID, List<Ocorrencia>> ocorrenciasDoCliente = new HashMap<>();
		List<Ocorrencia> semCliente = new ArrayList<>();
		for (OcorrenciasDaEmpresa.Resumo o : ocorrencias.doPeriodo(inicio, fim)) {
			Ocorrencia linha = new Ocorrencia(o.id(), o.numero(), o.data(), o.hora(), o.tipo(), o.status());
			Optional<ViagensDaEmpresa.Resumo> viagem = o.viagemId() == null ? Optional.empty()
					: Optional.ofNullable(viagemPorId.get(o.viagemId()))
						.or(() -> viagens.buscar(o.viagemId()).map(ViagensDaEmpresa.Viagem::resumo));
			if (viagem.isEmpty()) {
				semCliente.add(linha);
				continue;
			}
			ViagensDaEmpresa.Resumo v = viagem.get();
			anotar(v, nomeDoCliente, contratosDoCliente);
			porCliente.computeIfAbsent(v.clienteId(), k -> new ArrayList<>());
			ocorrenciasDoCliente.computeIfAbsent(v.clienteId(), k -> new ArrayList<>()).add(linha);
		}

		List<LinhaDoCliente> clientes = porCliente.entrySet()
			.stream()
			.map(e -> new LinhaDoCliente(e.getKey(), nomeDoCliente.get(e.getKey()),
					List.copyOf(contratosDoCliente.get(e.getKey())), totais(e.getValue()),
					e.getValue().stream().filter(ServicoDeRelatorios::falhou).map(ServicoDeRelatorios::falha).toList(),
					ocorrenciasDoCliente.getOrDefault(e.getKey(), List.of())))
			.sorted(Comparator
				.comparing((LinhaDoCliente l) -> semArredondar(l.totais()),
						Comparator.nullsLast(Comparator.reverseOrder()))
				.thenComparing(LinhaDoCliente::cliente))
			.toList();

		List<ViagensDaEmpresa.Resumo> extras = doMes.stream()
			.filter(v -> "extra".equals(v.tipo()) && "concluida".equals(v.status()))
			.toList();
		int veiculos = (int) doMes.stream()
			.filter(v -> "concluida".equals(v.status()) && v.veiculoId() != null)
			.map(ViagensDaEmpresa.Resumo::veiculoId)
			.distinct()
			.count();
		LocalDate ultimoDia = hoje.isBefore(fim) ? hoje : fim;

		return new Relatorio(mes.toString(), YearMonth.from(hoje).toString(), totais(contadas), clientes, semCliente,
				motivos(contadas), extras.size(), veiculos, dias(inicio, ultimoDia, contadas, extras));
	}

	/** RN-7 da 039: um item por dia, de {@code inicio} a {@code fim}; vazio se o mês ainda não começou. */
	private static List<Dia> dias(LocalDate inicio, LocalDate fim, List<ViagensDaEmpresa.Resumo> contadas,
			List<ViagensDaEmpresa.Resumo> extras) {
		Map<LocalDate, List<ViagensDaEmpresa.Resumo>> porDia = contadas.stream()
			.collect(Collectors.groupingBy(ViagensDaEmpresa.Resumo::data));
		Map<LocalDate, Long> extrasPorDia = extras.stream()
			.collect(Collectors.groupingBy(ViagensDaEmpresa.Resumo::data, Collectors.counting()));
		List<Dia> dias = new ArrayList<>();
		for (LocalDate d = inicio; !d.isAfter(fim); d = d.plusDays(1)) {
			List<ViagensDaEmpresa.Resumo> doDia = porDia.getOrDefault(d, List.of());
			Totais t = totais(doDia);
			List<String> motivos = doDia.stream()
				.filter(ServicoDeRelatorios::naoRealizada)
				.map(v -> v.motivo() == null || v.motivo().isBlank() ? SEM_MOTIVO : v.motivo().trim())
				.toList();
			dias.add(new Dia(d, t.previstas(), t.realizadas(), t.naoRealizadas(),
					extrasPorDia.getOrDefault(d, 0L).intValue(), motivos));
		}
		return dias;
	}

	private static void anotar(ViagensDaEmpresa.Resumo v, Map<UUID, String> nomes, Map<UUID, Set<String>> contratos) {
		nomes.putIfAbsent(v.clienteId(), v.cliente());
		contratos.computeIfAbsent(v.clienteId(), k -> new TreeSet<>()).add(v.contrato());
	}

	private static boolean naoRealizada(ViagensDaEmpresa.Resumo v) {
		return "nao_realizada".equals(v.status());
	}

	private static boolean atrasada(ViagensDaEmpresa.Resumo v) {
		return "concluida".equals(v.status()) && v.acimaDaTolerancia();
	}

	private static boolean falhou(ViagensDaEmpresa.Resumo v) {
		return naoRealizada(v) || atrasada(v);
	}

	private static Falha falha(ViagensDaEmpresa.Resumo v) {
		return new Falha(v.id(), v.numero(), v.codigo(), v.data(), v.linha(), v.turno(), v.sentido(),
				naoRealizada(v) ? "nao_realizada" : "atraso", v.atrasoMin(), v.motivo());
	}

	static Totais totais(List<ViagensDaEmpresa.Resumo> contadas) {
		int naoRealizadas = (int) contadas.stream().filter(ServicoDeRelatorios::naoRealizada).count();
		int realizadas = contadas.size() - naoRealizadas;
		int atrasos = (int) contadas.stream().filter(ServicoDeRelatorios::atrasada).count();
		return new Totais(contadas.size(), realizadas, naoRealizadas, atrasos, pontualidade(realizadas, atrasos));
	}

	/** RN-2: a mesma conta da 026 (RN-3), com uma casa e meia para cima. */
	static BigDecimal pontualidade(int realizadas, int atrasos) {
		if (realizadas <= 0) {
			return null;
		}
		return BigDecimal.valueOf((long) realizadas - atrasos)
			.multiply(BigDecimal.valueOf(100))
			.divide(BigDecimal.valueOf(realizadas), 1, RoundingMode.HALF_UP);
	}

	/** Para a ordem: Vertente 99,03% antes de Pedra Alta 99,02%, que mostram 99,0%. */
	private static BigDecimal semArredondar(Totais t) {
		if (t.realizadas() <= 0) {
			return null;
		}
		return BigDecimal.valueOf((long) t.realizadas() - t.atrasos())
			.divide(BigDecimal.valueOf(t.realizadas()), 12, RoundingMode.HALF_UP);
	}

	private static List<Motivo> motivos(List<ViagensDaEmpresa.Resumo> contadas) {
		Map<String, int[]> porMotivo = new HashMap<>();
		for (ViagensDaEmpresa.Resumo v : contadas) {
			if (!falhou(v)) {
				continue;
			}
			String texto = v.motivo() == null || v.motivo().isBlank() ? SEM_MOTIVO : v.motivo().trim();
			int[] conta = porMotivo.computeIfAbsent(texto, k -> new int[2]);
			conta[naoRealizada(v) ? 1 : 0]++;
		}
		return porMotivo.entrySet()
			.stream()
			.map(e -> new Motivo(e.getKey(), e.getValue()[0], e.getValue()[1], e.getValue()[0] + e.getValue()[1]))
			.sorted(Comparator.comparingInt(Motivo::total).reversed().thenComparing(Motivo::motivo))
			.toList();
	}

}
