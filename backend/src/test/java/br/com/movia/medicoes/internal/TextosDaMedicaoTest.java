package br.com.movia.medicoes.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Demanda 026b: os textos do recálculo (RN-6) e das recusas (RN-3), sem banco. */
class TextosDaMedicaoTest {

	@Test
	void rn6_aDescricaoDoItemContaUmaFalhaAMenos() {
		assertThat(AcoesNaMedicao.contarUmaAMenos("Glosa — 7 atrasos acima da tolerância × R$ 150,00"))
			.isEqualTo("Glosa — 6 atrasos acima da tolerância × R$ 150,00");
		assertThat(AcoesNaMedicao.contarUmaAMenos("Glosa — 3 viagens não realizadas × R$ 650,00"))
			.isEqualTo("Glosa — 2 viagens não realizadas × R$ 650,00");
		assertThat(AcoesNaMedicao.contarUmaAMenos("Glosa — 2 viagens não realizadas × R$ 650,00"))
			.isEqualTo("Glosa — 1 viagem não realizada × R$ 650,00");
		assertThat(AcoesNaMedicao.contarUmaAMenos("Glosa — 2 atrasos acima da tolerância × R$ 150,00"))
			.isEqualTo("Glosa — 1 atraso acima da tolerância × R$ 150,00");
		assertThat(AcoesNaMedicao.contarUmaAMenos("Glosa — 1 atraso acima da tolerância × R$ 150,00"))
			.isEqualTo("Glosa — 0 atrasos acima da tolerância × R$ 150,00");
		assertThat(AcoesNaMedicao.contarUmaAMenos("Glosa de atrasos")).isEqualTo("Glosa de atrasos");
	}

	@Test
	void rn6_oAbonoNoItemConcordaComOTipoDeFalha() {
		assertThat(ServicoDeMedicoes.textoDoAbono("atraso", 1)).isEqualTo("1 abonado");
		assertThat(ServicoDeMedicoes.textoDoAbono("atraso", 2)).isEqualTo("2 abonados");
		assertThat(ServicoDeMedicoes.textoDoAbono("nao_realizada", 1)).isEqualTo("1 abonada");
		assertThat(ServicoDeMedicoes.textoDoAbono("nao_realizada", 2)).isEqualTo("2 abonadas");
		assertThat(ServicoDeMedicoes.textoDoAbono("atraso", 0)).isNull();
		assertThat(ServicoDeMedicoes.textoDoAbono(null, 1)).isNull();
	}

	@Test
	void rn3_aRecusaDizOStatusDaMedicao() {
		assertThat(ProblemaDaMedicao.foraDoStatus("enviada_ao_cliente").getMessage())
			.isEqualTo("Esta ação não vale para uma medição enviada ao cliente.");
		assertThat(ProblemaDaMedicao.foraDoStatus("rascunho").getMessage())
			.isEqualTo("Esta ação não vale para uma medição em rascunho.");
		assertThat(ProblemaDaMedicao.foraDoStatus("faturada").getMessage())
			.isEqualTo("Esta ação não vale para uma medição faturada.");
	}

	@Test
	void rn4_026c_oNumeroDaNfAceitaComESemPonto_eOVencimentoEmDoisFormatos() {
		assertThat(AcoesNaMedicao.numeroDaNf("1285")).isEqualTo(1285);
		assertThat(AcoesNaMedicao.numeroDaNf(" 1.285 ")).isEqualTo(1285);
		assertThat(AcoesNaMedicao.numeroDaNf("")).isNull();
		assertThat(AcoesNaMedicao.numeroDaNf("0")).isNull();
		assertThat(AcoesNaMedicao.numeroDaNf("NF 12")).isNull();
		assertThat(AcoesNaMedicao.numeroDaNf(null)).isNull();
		assertThat(AcoesNaMedicao.milhar(1285)).isEqualTo("1.285");
		assertThat(AcoesNaMedicao.milhar(42)).isEqualTo("42");

		assertThat(AcoesNaMedicao.data("10/11/2026")).isEqualTo(java.time.LocalDate.of(2026, 11, 10));
		assertThat(AcoesNaMedicao.data("2026-11-10")).isEqualTo(java.time.LocalDate.of(2026, 11, 10));
		assertThat(AcoesNaMedicao.data("31/02/2026")).isNull();
		assertThat(AcoesNaMedicao.data("2026-02-31")).isNull();
		assertThat(AcoesNaMedicao.data(" ")).isNull();
	}

	@Test
	void rn6_026c_aDescricaoDaContaUsaOMesAbreviado() {
		assertThat(AcoesNaMedicao.mesAbreviado("2026-09-01")).isEqualTo("set/2026");
		assertThat(AcoesNaMedicao.mesAbreviado("2026-03-01")).isEqualTo("mar/2026");
	}

}
