package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.motoristas.AusenciasDosMotoristas.Ausencia;
import br.com.movia.motoristas.internal.ServicoDeAusencias.ViagemNoPeriodo;

/** Os textos da demanda 034 (RN-9, RN-12 e RN-16), sem banco. */
class TextosDasAusenciasTest {

	static final LocalDate D = LocalDate.of(2026, 10, 6);

	@Test
	void rn12_avisoComAsViagensDoPeriodo_ateCinco_depoisEMaisN() {
		ViagemNoPeriodo v015 = new ViagemNoPeriodo(UUID.randomUUID(), "015", D, "07:05");
		ViagemNoPeriodo v036 = new ViagemNoPeriodo(UUID.randomUUID(), "036", D, "18:05");
		assertThat(ServicoDeAusencias.textoDoAviso("Thiago Santos", List.of(v015, v036))).isEqualTo(
				"Thiago Santos está escalado em 2 viagens nesse período: 015 (06/10, 07:05) e 036 (06/10, 18:05). "
						+ "Depois de salvar, troque o motorista na escala do dia.");
		assertThat(ServicoDeAusencias.textoDoAviso("Thiago Santos", List.of(v015))).isEqualTo(
				"Thiago Santos está escalado em 1 viagem nesse período: 015 (06/10, 07:05). "
						+ "Depois de salvar, troque o motorista na escala do dia.");
		assertThat(ServicoDeAusencias.textoDoAviso("Thiago Santos", List.of())).isNull();

		List<ViagemNoPeriodo> oito = new ArrayList<>();
		for (int i = 0; i < 8; i++) {
			oito.add(new ViagemNoPeriodo(UUID.randomUUID(), "015", D.plusDays(i), "07:05"));
		}
		assertThat(ServicoDeAusencias.textoDoAviso("Thiago Santos", oito)).isEqualTo(
				"Thiago Santos está escalado em 8 viagens nesse período: 015 (06/10, 07:05), 015 (07/10, 07:05), "
						+ "015 (08/10, 07:05), 015 (09/10, 07:05), 015 (10/10, 07:05) e mais 3. "
						+ "Depois de salvar, troque o motorista na escala do dia.");
	}

	@Test
	void rn9_textoNaEscala_eNaFraseDoConflito() {
		UUID m = UUID.randomUUID();
		assertThat(new Ausencia(UUID.randomUUID(), m, "folga", D, D).textoNoDia(D)).isEqualTo("Folga");
		assertThat(new Ausencia(UUID.randomUUID(), m, "ferias", D.minusDays(15), D.plusDays(14)).textoNoDia(D))
			.isEqualTo("Férias até 20/10/2026");
		assertThat(new Ausencia(UUID.randomUUID(), m, "afastamento", D, D.plusDays(2)).textoNoDia(D))
			.isEqualTo("Afastamento até 08/10/2026");
		assertThat(new Ausencia(UUID.randomUUID(), m, "afastamento", D, D).naFrase()).isEqualTo("em afastamento");
		assertThat(Ausencia.naFrase("ferias")).isEqualTo("de férias");
	}

	@Test
	void rn16_osTextosDoHistorico() {
		assertThat("Registrou " + ServicoDeAusencias.nomeDoTipo("ferias") + ": "
				+ ServicoDeAusencias.periodo(LocalDate.of(2026, 9, 21), LocalDate.of(2026, 10, 20)))
			.isEqualTo("Registrou férias: 21/09/2026 a 20/10/2026");
		assertThat("Registrou " + ServicoDeAusencias.nomeDoTipo("folga") + ": " + ServicoDeAusencias.periodo(D, D))
			.isEqualTo("Registrou folga: 06/10/2026");
		assertThat("Alterou " + ServicoDeAusencias.comArtigo("folga") + " de " + ServicoDeAusencias.periodo(D, D))
			.isEqualTo("Alterou a folga de 06/10/2026");
		assertThat(ServicoDeAusencias.comArtigo("afastamento")).isEqualTo("o afastamento");
		assertThat(ServicoDeAusencias.periodoNaFrase(D, D)).isEqualTo("em 06/10/2026");
	}

}
