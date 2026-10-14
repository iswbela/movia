package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;

import org.junit.jupiter.api.Test;

import br.com.movia.importacao.Celula;

/** Demanda 012b: leitura dos valores do motorista e a máscara das amostras, sem banco. */
class ValoresDaPlanilhaDeMotoristasTest {

	@Test
	void ca4_amostraComSoNumerosEPontuacaoE9DigitosOuMaisSaiMascarada() {
		assertThat(ImportacaoDeMotoristas.mascararAmostra("123.456.789-09")).isEqualTo("*******8909");
		assertThat(ImportacaoDeMotoristas.mascararAmostra("31 98877-6655")).isEqualTo("*******6655");
		assertThat(ImportacaoDeMotoristas.mascararAmostra("(31) 98877-6655")).isEqualTo("*******6655");
		assertThat(ImportacaoDeMotoristas.mascararAmostra("12345678900")).isEqualTo("*******8900");
		assertThat(ImportacaoDeMotoristas.mascararAmostra("933990731")).isEqualTo("*******0731");
		// como estão: datas, nomes, categorias e números curtos
		assertThat(ImportacaoDeMotoristas.mascararAmostra("15/08/2030")).isEqualTo("15/08/2030");
		assertThat(ImportacaoDeMotoristas.mascararAmostra("Lívia Moreira")).isEqualTo("Lívia Moreira");
		assertThat(ImportacaoDeMotoristas.mascararAmostra("AD")).isEqualTo("AD");
		assertThat(ImportacaoDeMotoristas.mascararAmostra("8877-6655")).isEqualTo("8877-6655");
		assertThat(ImportacaoDeMotoristas.mascararAmostra("CNH 12345678900")).isEqualTo("CNH 12345678900");
	}

	@Test
	void ca6_categoriaDeEAdEAe_semDiferenciarMaiusculas() {
		assertThat(ImportacaoDeMotoristas.categoria("d")).isEqualTo("D");
		assertThat(ImportacaoDeMotoristas.categoria(" E ")).isEqualTo("E");
		assertThat(ImportacaoDeMotoristas.categoria("AD")).isEqualTo("D");
		assertThat(ImportacaoDeMotoristas.categoria("ae")).isEqualTo("E");
		assertThat(ImportacaoDeMotoristas.categoria("B")).isNull();
		assertThat(ImportacaoDeMotoristas.categoria("C")).isNull();
	}

	@Test
	void ca6_cpfECnhCom9Ou10DigitosVoltamComOsZerosAEsquerda() {
		assertThat(ImportacaoDeMotoristas.numeroDoDocumento(new Celula("933990731", new BigDecimal("933990731"), null)))
			.isEqualTo("00933990731");
		assertThat(ImportacaoDeMotoristas.numeroDoDocumento(Celula.deTexto("009.339.907-31"))).isEqualTo("00933990731");
		assertThat(ImportacaoDeMotoristas.numeroDoDocumento(Celula.deTexto("1234567890"))).isEqualTo("01234567890");
		assertThat(ImportacaoDeMotoristas.numeroDoDocumento(Celula.deTexto("12345678"))).isEqualTo("12345678");
		assertThat(ImportacaoDeMotoristas.numeroDoDocumento(Celula.VAZIA)).isEmpty();
	}

	@Test
	void ca5_rotuloDaValidadeNaDiferenca() {
		assertThat(ImportacaoDeMotoristas.validadeDe("CNH")).isEqualTo("Validade da CNH");
		assertThat(ImportacaoDeMotoristas.validadeDe("Curso de transporte coletivo"))
			.isEqualTo("Validade do curso de transporte coletivo");
		assertThat(ImportacaoDeMotoristas.validadeDe("Exame toxicológico")).isEqualTo("Validade do exame toxicológico");
	}

}
