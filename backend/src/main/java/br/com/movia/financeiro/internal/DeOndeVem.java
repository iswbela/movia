package br.com.movia.financeiro.internal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contas.ContasDaEmpresa;
import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.medicoes.MedicoesDaEmpresa;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * "De onde vem" a conta, na gaveta da conta (demanda 030d, RN-3 e RN-4): o contrato (o da 030a, RN-5), a
 * medição do mês da conta e a do mês anterior. Só leitura, numa transação com a empresa do contexto: a conta
 * de outra empresa não existe (404, RN-13). O cliente, o contato e os valores do cliente a tela já tem.
 */
@Service
class DeOndeVem {

	private static final Pattern MES_DA_DESCRICAO = Pattern.compile("medição (\\p{L}{3})/(\\d{4})",
			Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
	private static final List<String> MESES = List.of("jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set",
			"out", "nov", "dez");

	/**
	 * A gaveta da conta.
	 * @param contrato nulo sem contrato identificado (e na conta a pagar)
	 * @param competencia o mês da conta ("2026-08"): o da medição ligada, senão o da descrição; nulo sem mês
	 * @param medicao a medição do mês da conta no sistema; nula sem ela
	 * @param viagensDesde o dia da viagem mais antiga no sistema; nulo sem viagem
	 * @param mesAnterior a medição do contrato no mês anterior ao de hoje; nula sem ela
	 */
	record Gaveta(UUID contaId, Contrato contrato, String competencia, Medicao medicao, LocalDate viagensDesde,
			MesAnterior mesAnterior) {
	}

	/** @param modelo {@code fixo_mensal_por_veiculo}, {@code por_viagem} ou {@code por_km} */
	record Contrato(UUID id, String numero, String modelo, String objeto, LocalDate vigenciaInicio,
			LocalDate vigenciaFim) {
	}

	/** @param pontualidade em %, com uma casa; nula sem viagem realizada */
	record Medicao(UUID id, String competencia, String status, int previstas, int realizadas, int extras,
			BigDecimal pontualidade, int kmEmLinha) {
	}

	/** @param faturada a medição já tem nota (RN-3: senão, "(ainda sem nota)") */
	record MesAnterior(String competencia, BigDecimal valor, boolean faturada) {
	}

	private final TransactionTemplate transacao;
	private final ContasDaEmpresa contas;
	private final ContratosDaEmpresa contratos;
	private final MedicoesDaEmpresa medicoes;
	private final ViagensDaEmpresa viagens;

	DeOndeVem(TransactionTemplate transacao, ContasDaEmpresa contas, ContratosDaEmpresa contratos,
			MedicoesDaEmpresa medicoes, ViagensDaEmpresa viagens) {
		this.transacao = transacao;
		this.contas = contas;
		this.contratos = contratos;
		this.medicoes = medicoes;
		this.viagens = viagens;
	}

	/** A gaveta da conta; vazia se a conta não existe na empresa do contexto. */
	Optional<Gaveta> daConta(UUID contaId, LocalDate hoje) {
		return transacao.execute(s -> {
			Optional<ContasDaEmpresa.Conta> achada = contas.todas().stream().filter(c -> c.id().equals(contaId)).findFirst();
			if (achada.isEmpty()) {
				return Optional.<Gaveta>empty();
			}
			ContasDaEmpresa.Conta conta = achada.get();
			if (conta.tipo() == ContasDaEmpresa.Tipo.PAGAR) {
				return Optional.of(new Gaveta(contaId, null, null, null, null, null));
			}
			List<ServicoDoFinanceiro.Contrato> todos = contratos.listar()
				.stream()
				.map(c -> new ServicoDoFinanceiro.Contrato(c.id(), c.numero(), c.clienteId()))
				.toList();
			Map<UUID, MedicoesDaEmpresa.Resumo> ligada = conta.medicaoId() == null ? Map.of()
					: medicoes.porIds(List.of(conta.medicaoId()))
						.stream()
						.collect(Collectors.toMap(MedicoesDaEmpresa.Resumo::id, m -> m));
			ServicoDoFinanceiro.Conta doPainel = ServicoDoFinanceiro.conta(conta, ligada,
					todos.stream()
						.filter(c -> c.clienteId() != null)
						.collect(Collectors.groupingBy(ServicoDoFinanceiro.Contrato::clienteId)));
			String competencia = doPainel.competenciaDaMedicao() != null ? doPainel.competenciaDaMedicao()
					: competenciaDaDescricao(conta.descricao());
			Optional<ContratosDaEmpresa.Contrato> contrato = todos.stream()
				.filter(c -> c.numero().equals(doPainel.contrato()))
				.findFirst()
				.flatMap(c -> contratos.buscar(c.id()));
			Medicao medicao = null;
			MesAnterior mesAnterior = null;
			if (contrato.isPresent()) {
				UUID id = contrato.get().id();
				if (competencia != null) {
					medicao = medicoes.doContrato(id, YearMonth.parse(competencia))
						.filter(o -> conta.medicaoId() == null || o.resumo().id().equals(conta.medicaoId()))
						.map(DeOndeVem::medicao)
						.orElse(null);
				}
				mesAnterior = medicoes.doContrato(id, YearMonth.from(hoje).minusMonths(1))
					.map(o -> new MesAnterior(o.resumo().competencia(), o.resumo().valor(),
							"faturada".equals(o.resumo().status())))
					.orElse(null);
			}
			return Optional.of(new Gaveta(contaId, contrato.map(DeOndeVem::contrato).orElse(null), competencia, medicao,
					viagens.primeiroDia().orElse(null), mesAnterior));
		});
	}

	/** "NF 1.282 — medição ago/2026" vira "2026-08"; nulo sem o mês na descrição. */
	static String competenciaDaDescricao(String descricao) {
		Matcher m = MES_DA_DESCRICAO.matcher(descricao == null ? "" : descricao);
		if (!m.find()) {
			return null;
		}
		int mes = MESES.indexOf(m.group(1).toLowerCase(Locale.ROOT));
		return mes < 0 ? null : YearMonth.of(Integer.parseInt(m.group(2)), mes + 1).toString();
	}

	private static Contrato contrato(ContratosDaEmpresa.Contrato c) {
		return new Contrato(c.id(), c.numero(), c.cobranca() == null ? null : c.cobranca().modelo(), c.objeto(),
				c.vigenciaInicio(), c.vigenciaFim());
	}

	private static Medicao medicao(MedicoesDaEmpresa.Operacao o) {
		MedicoesDaEmpresa.Resumo r = o.resumo();
		return new Medicao(r.id(), r.competencia(), r.status(), r.previstas(), r.realizadas(), r.extras(),
				r.pontualidade(), o.kmEmLinha());
	}

}
