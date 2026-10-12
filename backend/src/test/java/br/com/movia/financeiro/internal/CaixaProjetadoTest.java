package br.com.movia.financeiro.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.contas.ContasDaEmpresa;

/** A conta do caixa projetado (030b), sem banco: feriados, dia útil, janela e simulação. */
class CaixaProjetadoTest {

	static final LocalDate D = LocalDate.of(2026, 10, 6);
	static final UUID CLIENTE = UUID.randomUUID();

	@Test
	void rn4_osFeriadosNacionaisDaListaDoProdutoComONome() {
		assertThat(Feriados.nome(LocalDate.of(2026, 10, 12))).contains("Feriado de N. Sra. Aparecida");
		assertThat(Feriados.nome(LocalDate.of(2026, 11, 2))).contains("Feriado de Finados");
		assertThat(Feriados.nome(LocalDate.of(2027, 1, 1))).contains("Feriado de Confraternização Universal");
		// Sexta-feira Santa pela Páscoa: 03/04/2026 e 26/03/2027.
		assertThat(Feriados.nome(LocalDate.of(2026, 4, 3))).contains("Feriado de Sexta-feira Santa");
		assertThat(Feriados.nome(LocalDate.of(2027, 3, 26))).contains("Feriado de Sexta-feira Santa");
		for (LocalDate d : List.of(LocalDate.of(2026, 4, 21), LocalDate.of(2026, 5, 1), LocalDate.of(2026, 9, 7),
				LocalDate.of(2026, 11, 15), LocalDate.of(2026, 11, 20), LocalDate.of(2026, 12, 25))) {
			assertThat(Feriados.nome(d)).as(d.toString()).isPresent();
		}
		// P-1: sem Carnaval nem feriados municipais.
		assertThat(Feriados.nome(LocalDate.of(2026, 2, 17))).isEmpty();
		assertThat(Feriados.nome(LocalDate.of(2026, 10, 13))).isEmpty();
	}

	@Test
	void rn4_recebimentoNoProximoDiaUtil_pagamentoNoDiaUtilAnterior() {
		// Sáb 10/10, com o feriado de seg 12/10: entra ter 13/10; sai sex 09/10.
		assertThat(Feriados.proximoDiaUtil(LocalDate.of(2026, 10, 10))).isEqualTo(LocalDate.of(2026, 10, 13));
		assertThat(Feriados.diaUtilAnterior(LocalDate.of(2026, 10, 10))).isEqualTo(LocalDate.of(2026, 10, 9));
		// Sáb 31/10, véspera de Finados: entra ter 03/11.
		assertThat(Feriados.proximoDiaUtil(LocalDate.of(2026, 10, 31))).isEqualTo(LocalDate.of(2026, 11, 3));
		assertThat(Feriados.diaUtilAnterior(LocalDate.of(2026, 10, 25))).isEqualTo(LocalDate.of(2026, 10, 23));
	}

	@Test
	void ca2_ca3_saldoDoDiaDeslocamentoEJanelaDe31Dias() {
		List<ContasDaEmpresa.Conta> contas = List.of(receber("CR-1", "1000", "2026-10-10"),
				pagar("CP-1", "300", "2026-10-10"), pagar("CP-2", "50", "2026-10-07"),
				// Quitada, vencida e fora da janela não entram.
				new ContasDaEmpresa.Conta(UUID.randomUUID(), ContasDaEmpresa.Tipo.PAGAR, "CP-3", "Paga", "X", null,
						null, new BigDecimal("999"), LocalDate.of(2026, 10, 8), LocalDate.of(2026, 10, 1)),
				pagar("CP-4", "888", "2026-10-01"), receber("CR-2", "777", "2026-11-07"),
				// Vence em D + 30 (qui 05/11): entra no último dia.
				receber("CR-3", "10", "2026-11-05"));
		CaixaProjetado.Caixa caixa = CaixaProjetado.projetar(D, Optional.of(new BigDecimal("500")), contas,
				Map.of(CLIENTE, "Mineração Pedra Alta"));

		assertThat(caixa.dias()).hasSize(31);
		assertThat(caixa.dias().getFirst().data()).isEqualTo(D);
		assertThat(caixa.dias().getLast().data()).isEqualTo(LocalDate.of(2026, 11, 5));
		assertThat(saldo(caixa, "2026-10-06")).isEqualByComparingTo("500");
		assertThat(saldo(caixa, "2026-10-07")).isEqualByComparingTo("450");
		assertThat(saldo(caixa, "2026-10-09")).isEqualByComparingTo("150");
		assertThat(saldo(caixa, "2026-10-12")).isEqualByComparingTo("150");
		assertThat(saldo(caixa, "2026-10-13")).isEqualByComparingTo("1150");
		assertThat(saldo(caixa, "2026-11-05")).isEqualByComparingTo("1160");

		CaixaProjetado.Lancamento cr1 = dia(caixa, "2026-10-13").lancamentos().getFirst();
		assertThat(cr1.numero()).isEqualTo("CR-1");
		assertThat(cr1.deslocada()).isTrue();
		assertThat(cr1.cliente()).isEqualTo("Mineração Pedra Alta");
		assertThat(cr1.vencimento()).isEqualTo(LocalDate.of(2026, 10, 10));
		assertThat(dia(caixa, "2026-10-07").lancamentos().getFirst().deslocada()).isFalse();
		assertThat(dia(caixa, "2026-10-12").feriado()).isEqualTo("Feriado de N. Sra. Aparecida");
		assertThat(dia(caixa, "2026-10-12").fimDeSemana()).isFalse();
		assertThat(dia(caixa, "2026-10-10").fimDeSemana()).isTrue();
		assertThat(caixa.dias().stream().flatMap(d -> d.lancamentos().stream()).map(CaixaProjetado.Lancamento::numero))
			.containsExactlyInAnyOrder("CR-1", "CP-1", "CP-2", "CR-3");
	}

	@Test
	void ca5_simulacao_aVencidaDeMaiorValorNoSegundoDiaUtilDepoisDeD() {
		List<ContasDaEmpresa.Conta> contas = List.of(receber("CR-1281", "5000", "2026-09-20"),
				receber("CR-1282", "24200", "2026-09-30"), receber("CR-1279", "233730", "2026-10-10"));
		CaixaProjetado.Simulacao s = CaixaProjetado.simulacao(D, contas, Map.of());
		assertThat(s.conta().numero()).isEqualTo("CR-1282");
		assertThat(s.dia()).isEqualTo(LocalDate.of(2026, 10, 8));
		// Sexta 09/10: seg 12/10 é feriado, então ter 13 e qua 14.
		assertThat(CaixaProjetado.segundoDiaUtilDepois(LocalDate.of(2026, 10, 9))).isEqualTo(LocalDate.of(2026, 10, 14));
		// Sem vencida, sem simulação.
		assertThat(CaixaProjetado.simulacao(D, List.of(receber("CR-1", "1", "2026-10-10")), Map.of())).isNull();
	}

	@Test
	void rn12_semSaldoInformado_semDiasNemSimulacao() {
		CaixaProjetado.Caixa caixa = CaixaProjetado.projetar(D, Optional.empty(),
				List.of(receber("CR-1282", "24200", "2026-09-30")), Map.of());
		assertThat(caixa.saldoHoje()).isNull();
		assertThat(caixa.dias()).isEmpty();
		assertThat(caixa.simulacao()).isNull();
	}

	@Test
	void rn4_pagamentoDeHojeNumSabadoSaiHoje() {
		LocalDate sabado = LocalDate.of(2026, 10, 10);
		CaixaProjetado.Caixa caixa = CaixaProjetado.projetar(sabado, Optional.of(BigDecimal.TEN),
				List.of(pagar("CP-1", "4", "2026-10-10")), Map.of());
		assertThat(caixa.dias().getFirst().saldo()).isEqualByComparingTo("6");
	}

	private static ContasDaEmpresa.Conta receber(String numero, String valor, String vencimento) {
		return new ContasDaEmpresa.Conta(UUID.randomUUID(), ContasDaEmpresa.Tipo.RECEBER, numero, "NF — " + numero,
				null, CLIENTE, null, new BigDecimal(valor), LocalDate.parse(vencimento), null);
	}

	private static ContasDaEmpresa.Conta pagar(String numero, String valor, String vencimento) {
		return new ContasDaEmpresa.Conta(UUID.randomUUID(), ContasDaEmpresa.Tipo.PAGAR, numero, "Fornecedor " + numero,
				"Frota", null, null, new BigDecimal(valor), LocalDate.parse(vencimento), null);
	}

	private static CaixaProjetado.Dia dia(CaixaProjetado.Caixa caixa, String data) {
		return caixa.dias().stream().filter(d -> d.data().equals(LocalDate.parse(data))).findFirst().orElseThrow();
	}

	private static BigDecimal saldo(CaixaProjetado.Caixa caixa, String data) {
		return dia(caixa, data).saldo();
	}

}
