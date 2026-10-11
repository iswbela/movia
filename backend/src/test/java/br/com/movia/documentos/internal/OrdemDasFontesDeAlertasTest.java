package br.com.movia.documentos.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.core.annotation.Order;

import br.com.movia.documentos.FonteDeAlertas;

/**
 * 016c (RN-16): a ordem das fontes de alertas é explícita, documentos, preventivas e avisos, e não depende da
 * ordem em que o Spring as injeta.
 */
class OrdemDasFontesDeAlertasTest {

	@Order(FonteDeAlertas.ORDEM_PROBLEMAS)
	static class Avisos implements FonteDeAlertas {

		@Override
		public String categoria() {
			return "problema";
		}

		@Override
		public List<Alerta> alertas(LocalDate hoje) {
			return List.of();
		}

	}

	@Order(FonteDeAlertas.ORDEM_PREVENTIVAS)
	static class Preventivas implements FonteDeAlertas {

		@Override
		public String categoria() {
			return "preventiva";
		}

		@Override
		public List<Alerta> alertas(LocalDate hoje) {
			return List.of();
		}

	}

	@Test
	void rn16_preventivasAntesDosAvisos_emQualquerOrdemDeInjecao() {
		PainelDeAlertas painel = new PainelDeAlertas(null, List.of(), List.of(new Avisos(), new Preventivas()));

		assertThat(painel.fontes()).extracting(FonteDeAlertas::categoria).containsExactly("preventiva", "problema");
	}

}
