package br.com.movia.ponto.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.ponto.internal.AjustesDoPonto.Ajuste;
import br.com.movia.ponto.internal.AjustesDoPonto.Batida;
import br.com.movia.ponto.internal.AjustesDoPonto.Importada;

/** Demanda 047b: as batidas válidas depois dos ajustes, sem banco (RN-1). */
class AjustesDoPontoTest {

	static final LocalDate DIA = LocalDate.of(2026, 9, 5);
	static final Instant T0 = Instant.parse("2026-09-05T08:00:00Z");

	final Importada a = new Importada(UUID.randomUUID(), T0, 1, null);
	final Importada b = new Importada(UUID.randomUUID(), T0.plusSeconds(3600), 2, null);

	@Test
	void semAjuste_todasValidas() {
		assertThat(AjustesDoPonto.validas(AjustesDoPonto.aplicar(List.of(a, b), List.of()))).containsExactly(a.quando(),
				b.quando());
	}

	@Test
	void ca01_inclusao_entraNoCalculo() {
		Ajuste inc = ajuste("inclusao", null, null, T0.plusSeconds(7200), 1);
		List<Batida> todas = AjustesDoPonto.aplicar(List.of(a, b), List.of(inc));
		assertThat(AjustesDoPonto.validas(todas)).hasSize(3).contains(T0.plusSeconds(7200));
		assertThat(todas.getLast().origem()).isEqualTo(inc);
	}

	@Test
	void ca02_correcao_riscaAOriginal_eAcrescentaANova() {
		Ajuste cor = ajuste("correcao", a.id(), null, T0.plusSeconds(300), 1);
		List<Batida> todas = AjustesDoPonto.aplicar(List.of(a, b), List.of(cor));
		assertThat(todas).hasSize(3);
		assertThat(todas.getFirst().valida()).isFalse();
		assertThat(todas.getFirst().riscadaPor()).isEqualTo(cor);
		assertThat(todas.getFirst().diaDoAjuste()).isEqualTo(DIA);
		assertThat(AjustesDoPonto.validas(todas)).containsExactly(T0.plusSeconds(300), b.quando());
	}

	@Test
	void ca03_desconsideracao_saiDoCalculo_masContinuaNaLista() {
		Ajuste des = ajuste("desconsideracao", b.id(), null, null, 1);
		List<Batida> todas = AjustesDoPonto.aplicar(List.of(a, b), List.of(des));
		assertThat(todas).hasSize(2);
		assertThat(AjustesDoPonto.validas(todas)).containsExactly(a.quando());
	}

	@Test
	void ca09_desfazer_aCorrecao_aOriginalVolta_eANovaFicaDesfeita() {
		Ajuste cor = ajuste("correcao", a.id(), null, T0.plusSeconds(300), 1);
		Ajuste desf = ajuste("desfazer", null, cor.id(), null, 2);
		List<Batida> todas = AjustesDoPonto.aplicar(List.of(a, b), List.of(cor, desf));
		assertThat(todas).hasSize(3);
		assertThat(AjustesDoPonto.validas(todas)).containsExactly(a.quando(), b.quando());
		Batida nova = todas.stream().filter(x -> x.origem() != null).findFirst().orElseThrow();
		assertThat(nova.desfeitaPor()).isEqualTo(desf);
	}

	@Test
	void corrigirABatidaDeUmAjuste_apontaOAjuste() {
		Ajuste inc = ajuste("inclusao", null, null, T0.plusSeconds(7200), 1);
		Ajuste cor = ajuste("correcao", null, inc.id(), T0.plusSeconds(7500), 2);
		assertThat(AjustesDoPonto.validas(AjustesDoPonto.aplicar(List.of(a, b), List.of(inc, cor))))
			.containsExactly(a.quando(), b.quando(), T0.plusSeconds(7500));
	}

	private static Ajuste ajuste(String tipo, UUID batida, UUID alvo, Instant quando, int ordem) {
		return new Ajuste(UUID.randomUUID(), DIA, tipo, batida, alvo, quando, "Papeleta", null, "Ana",
				T0.plusSeconds(86400L * 10 + ordem));
	}

}
