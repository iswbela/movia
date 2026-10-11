package br.com.movia.financeiro.internal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import br.com.movia.contas.ContasDaEmpresa;

/**
 * O caixa projetado dos próximos 30 dias (demanda 030b), conta pura, sem banco: parte do último saldo
 * informado (RN-2), soma só as contas em aberto (RN-3), com o vencimento em fim de semana ou feriado levado ao
 * dia útil (RN-4), e fecha o saldo de cada dia (RN-5). A simulação (RN-9) é só a conta escolhida e o dia; quem
 * liga e desliga é a tela, que não grava nada.
 */
final class CaixaProjetado {

	/** RN-1: de D a D + 30, 31 dias. */
	static final int DIAS = 31;

	/**
	 * Uma conta no caixa.
	 * @param tipo {@code receber} (entra) ou {@code pagar} (sai)
	 * @param cliente o nome do cadastro, só na conta a receber; nulo sem cliente
	 * @param vencimento o vencimento gravado
	 * @param deslocada {@code true} quando o vencimento caiu em fim de semana ou feriado (RN-4)
	 */
	record Lancamento(String tipo, String numero, String descricao, String cliente, BigDecimal valor,
			LocalDate vencimento, boolean deslocada) {
	}

	/**
	 * Um dia da janela.
	 * @param feriado "Feriado de N. Sra. Aparecida"; nulo em dia sem feriado nacional
	 * @param fimDeSemana sábado ou domingo
	 * @param saldo o saldo no fim do dia: o do dia anterior + entradas − saídas
	 * @param lancamentos as contas do dia: as a receber primeiro, depois pelo vencimento e pelo número
	 */
	record Dia(LocalDate data, String feriado, boolean fimDeSemana, BigDecimal entradas, BigDecimal saidas,
			BigDecimal saldo, List<Lancamento> lancamentos) {
	}

	/**
	 * A simulação da RN-9: a conta a receber vencida de maior valor, num dia da janela.
	 * @param dia o segundo dia útil depois de D
	 */
	record Simulacao(Lancamento conta, LocalDate dia) {
	}

	/**
	 * O cartão.
	 * @param saldoHoje o último saldo informado até D; nulo sem saldo (RN-12), e aí sem dias nem simulação
	 * @param dias os 31 dias, de D a D + 30
	 * @param simulacao nula sem conta a receber vencida
	 */
	record Caixa(LocalDate hoje, BigDecimal saldoHoje, List<Dia> dias, Simulacao simulacao) {
	}

	private static final Comparator<Lancamento> ORDEM = Comparator
		.comparing((Lancamento l) -> "receber".equals(l.tipo()) ? 0 : 1)
		.thenComparing(Lancamento::vencimento)
		.thenComparing(Lancamento::numero);

	private CaixaProjetado() {
	}

	static Caixa projetar(LocalDate hoje, Optional<BigDecimal> saldo, List<ContasDaEmpresa.Conta> contas,
			Map<UUID, String> clientes) {
		if (saldo.isEmpty()) {
			return new Caixa(hoje, null, List.of(), null);
		}
		LocalDate fim = hoje.plusDays(DIAS - 1L);
		List<List<Lancamento>> porDia = new ArrayList<>();
		for (int i = 0; i < DIAS; i++) {
			porDia.add(new ArrayList<>());
		}
		for (ContasDaEmpresa.Conta c : contas) {
			if (c.quitadaEm() != null || c.vencimento().isBefore(hoje)) {
				continue; // RN-3: só as em aberto; a vencida só entra na simulação.
			}
			boolean receber = c.tipo() == ContasDaEmpresa.Tipo.RECEBER;
			LocalDate dia = receber ? Feriados.proximoDiaUtil(c.vencimento()) : Feriados.diaUtilAnterior(c.vencimento());
			if (dia.isBefore(hoje)) {
				dia = hoje; // pagamento que venceria antes de hoje por cair no fim de semana: sai hoje.
			}
			if (dia.isAfter(fim)) {
				continue;
			}
			int indice = (int) (dia.toEpochDay() - hoje.toEpochDay());
			porDia.get(indice).add(lancamento(c, clientes, !dia.equals(c.vencimento())));
		}
		List<Dia> dias = new ArrayList<>();
		BigDecimal corrente = saldo.get();
		for (int i = 0; i < DIAS; i++) {
			LocalDate data = hoje.plusDays(i);
			List<Lancamento> doDia = porDia.get(i).stream().sorted(ORDEM).toList();
			BigDecimal entradas = soma(doDia, "receber");
			BigDecimal saidas = soma(doDia, "pagar");
			corrente = corrente.add(entradas).subtract(saidas);
			dias.add(new Dia(data, Feriados.nome(data).orElse(null), Feriados.fimDeSemana(data), entradas, saidas,
					corrente, doDia));
		}
		return new Caixa(hoje, saldo.get(), dias, simulacao(hoje, contas, clientes));
	}

	/** RN-9: a conta a receber vencida de maior valor (empate: a mais antiga), no segundo dia útil depois de D. */
	static Simulacao simulacao(LocalDate hoje, List<ContasDaEmpresa.Conta> contas, Map<UUID, String> clientes) {
		return contas.stream()
			.filter(c -> c.tipo() == ContasDaEmpresa.Tipo.RECEBER && c.quitadaEm() == null
					&& c.vencimento().isBefore(hoje))
			.max(Comparator.comparing(ContasDaEmpresa.Conta::valor)
				.thenComparing(ContasDaEmpresa.Conta::vencimento, Comparator.reverseOrder())
				.thenComparing(ContasDaEmpresa.Conta::numero, Comparator.reverseOrder()))
			.map(c -> new Simulacao(lancamento(c, clientes, false), segundoDiaUtilDepois(hoje)))
			.orElse(null);
	}

	static LocalDate segundoDiaUtilDepois(LocalDate hoje) {
		return Feriados.proximoDiaUtil(Feriados.proximoDiaUtil(hoje.plusDays(1)).plusDays(1));
	}

	private static Lancamento lancamento(ContasDaEmpresa.Conta c, Map<UUID, String> clientes, boolean deslocada) {
		boolean receber = c.tipo() == ContasDaEmpresa.Tipo.RECEBER;
		return new Lancamento(receber ? "receber" : "pagar", c.numero(), c.descricao(),
				receber && c.clienteId() != null ? clientes.get(c.clienteId()) : null, c.valor(), c.vencimento(),
				deslocada);
	}

	private static BigDecimal soma(List<Lancamento> lancamentos, String tipo) {
		return lancamentos.stream()
			.filter(l -> tipo.equals(l.tipo()))
			.map(Lancamento::valor)
			.reduce(BigDecimal.ZERO, BigDecimal::add);
	}

}
