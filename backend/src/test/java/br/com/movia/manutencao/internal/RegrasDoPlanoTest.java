package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;

/** RN-2 da 024 (CA-3): próximo, faltam e situação calculados na leitura, com a pior das duas medidas. */
class RegrasDoPlanoTest {

	static final LocalDate HOJE = LocalDate.of(2026, 10, 6);

	@Test
	void ca3_porKm_vencidaHa1200_proximaCom420_emDiaCom1001() {
		assertThat(RegrasDoPlano.calcular(20000, null, 398846, null, 420046, HOJE)).satisfies(c -> {
			assertThat(c.proximoKm()).isEqualTo(418846);
			assertThat(c.faltamKm()).isEqualTo(-1200);
			assertThat(c.situacao()).isEqualTo(RegrasDoPlano.Situacao.VENCIDA);
			assertThat(c.medida()).isEqualTo("km");
			assertThat(c.progresso()).isEqualTo(100);
		});
		assertThat(RegrasDoPlano.calcular(15000, null, 487289, null, 501869, HOJE).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.PROXIMA);
		assertThat(RegrasDoPlano.calcular(15000, null, 0, null, 14000, HOJE).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.PROXIMA);
		assertThat(RegrasDoPlano.calcular(15000, null, 0, null, 13999, HOJE).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.EM_DIA);
	}

	@Test
	void ca3_porDias_proximaAte15Dias_vencidaAntesDeHoje() {
		RegrasDoPlano.Calculo c = RegrasDoPlano.calcular(null, 180, null, HOJE.minusDays(165), null, HOJE);
		assertThat(c.faltamDias()).isEqualTo(15);
		assertThat(c.proximaData()).isEqualTo(HOJE.plusDays(15));
		assertThat(c.situacao()).isEqualTo(RegrasDoPlano.Situacao.PROXIMA);
		assertThat(c.medida()).isEqualTo("dias");
		assertThat(RegrasDoPlano.calcular(null, 180, null, HOJE.minusDays(164), null, HOJE).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.EM_DIA);
		assertThat(RegrasDoPlano.calcular(null, 180, null, HOJE.minusDays(181), null, HOJE).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.VENCIDA);
	}

	@Test
	void ca3_comKmEDias_valeAPior() {
		// Em dia por km, mas vencida por dias.
		RegrasDoPlano.Calculo c = RegrasDoPlano.calcular(15000, 180, 100000, HOJE.minusDays(200), 101000, HOJE);
		assertThat(c.situacao()).isEqualTo(RegrasDoPlano.Situacao.VENCIDA);
		assertThat(c.medida()).isEqualTo("dias");
		assertThat(c.faltamDias()).isEqualTo(-20);
		assertThat(c.faltamKm()).isEqualTo(14000);
		// Mesma situação nas duas: a barra fica com o km.
		assertThat(RegrasDoPlano.calcular(15000, 180, 100000, HOJE.minusDays(10), 101000, HOJE).medida())
			.isEqualTo("km");
	}

	@Test
	void ca6_035_comOsLimitesDaEmpresa_420kmFicaEmDiaCom400EProximaCom1000() {
		// O 1005 da massa: troca de óleo, faltam 420 km.
		assertThat(RegrasDoPlano.calcular(20000, null, 0, null, 19580, HOJE, 400, 15).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.EM_DIA);
		assertThat(RegrasDoPlano.calcular(20000, null, 0, null, 19580, HOJE, 1000, 15).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.PROXIMA);
		// Por dias: faltam 10 dias, próxima com 15, em dia com 9.
		assertThat(RegrasDoPlano.calcular(null, 180, null, HOJE.minusDays(170), null, HOJE, 1000, 9).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.EM_DIA);
		assertThat(RegrasDoPlano.calcular(null, 180, null, HOJE.minusDays(170), null, HOJE, 1000, 15).situacao())
			.isEqualTo(RegrasDoPlano.Situacao.PROXIMA);
	}

	@Test
	void semKmAtual_itemSoPorKmFicaSemSituacao() {
		RegrasDoPlano.Calculo c = RegrasDoPlano.calcular(10000, null, 5000, null, null, HOJE);
		assertThat(c.proximoKm()).isEqualTo(15000);
		assertThat(c.situacao()).isNull();
		assertThat(c.medida()).isNull();
	}

}
