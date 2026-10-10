package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * Demanda 017a, RN-4 e RN-11: a linha de preventiva em Alertas usa o mesmo texto da coluna "Faltam"
 * da aba Plano preventivo (024, {@code textoDoFaltam} da tela), com ponto de milhar.
 */
class TextoDoFaltamTest {

	@ParameterizedTest
	@CsvSource(delimiter = '|', textBlock = """
			km   | -1200 |     | vencida há 1.200 km
			km   | -150  |     | vencida há 150 km
			km   | 420   |     | faltam 420 km
			km   | 0     |     | faltam 0 km
			dias |       | -1  | vencida há 1 dia
			dias |       | -3  | vencida há 3 dias
			dias |       | 1   | falta 1 dia
			dias |       | 10  | faltam 10 dias
			dias |       | 0   | faltam 0 dias
			""")
	void rn4_mesmoTextoDaAbaPlano(String medida, Integer faltamKm, Integer faltamDias, String esperado) {
		ServicoDeManutencao.ItemDoPlano item = new ServicoDeManutencao.ItemDoPlano(null, null, "1003", "Item", null,
				null, null, null, null, null, faltamKm, faltamDias, "vencida", medida, 0, null);
		assertThat(PreventivasNosAlertas.textoDoFaltam(item)).isEqualTo(esperado);
	}

}
