package br.com.movia.importacao.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;

import br.com.movia.importacao.ImportadorDePlanilha.Campo;
import br.com.movia.importacao.ImportadorDePlanilha.Preenchimento;

/** Demanda 060a, sem banco: as abas do modelo, os títulos na ordem dos campos e o exemplo de cada um (RN-2 e RN-3). */
class ModeloDaPlanilhaEscritaTest {

	@Test
	void aAbaDadosTemSoOsTitulos_eAsInstrucoesTemUmExemploPorColuna() throws Exception {
		List<Campo> campos = List.of(new Campo("prefixo", "Prefixo", "Ônibus", true, List.of("prefixo")),
				new Campo("ano", "Ano", "Ônibus", false, List.of("ano")));

		ModeloDaPlanilhaTest.Modelo modelo = ModeloDaPlanilhaTest.ler(ModeloDaPlanilha.escrever(campos,
				c -> new Preenchimento("Como preencher " + c.rotulo(), "exemplo de " + c.chave())));

		assertThat(modelo.abas()).containsExactly("Dados", "Instruções");
		assertThat(modelo.titulos()).containsExactly("Prefixo", "Ano");
		assertThat(modelo.linhasDeDados()).isZero();
		assertThat(modelo.exemplos()).containsExactly(Map.entry("Prefixo", "exemplo de prefixo"),
				Map.entry("Ano", "exemplo de ano"));
	}

}
