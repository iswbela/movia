package br.com.movia.contratos.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import org.junit.jupiter.api.Test;

/** Formatos pt-BR e conferências do cadastro (014c, RN-4, RN-10, RN-13 e CA-22), sem banco. */
class FormatosTest {

	@Test
	void ca22_reaisDatasCnpjETelefoneEmPtBr() {
		assertThat(Formatos.reais(new BigDecimal("58500"))).isEqualTo("R$ 58.500,00");
		assertThat(Formatos.reais(new BigDecimal("13.6"))).isEqualTo("R$ 13,60");
		assertThat(Formatos.data(LocalDate.of(2026, 11, 30))).isEqualTo("30/11/2026");
		assertThat(Formatos.cnpj("11.222.333/0001-81")).contains("11222333000181");
		assertThat(Formatos.cnpj("11.222.333/0001-82")).isEmpty();
		assertThat(Formatos.cnpj("00.000.000/0000-00")).isEmpty();
		assertThat(Formatos.cnpjFormatado("11222333000181")).isEqualTo("11.222.333/0001-81");
		assertThat(Formatos.telefone("37900001111")).contains("(37) 90000-1111");
		assertThat(Formatos.telefone("(31) 3000-0101")).contains("(31) 3000-0101");
		assertThat(Formatos.telefone("90000-1111")).isEmpty();
		assertThat(Formatos.email("joana.prado@exemplo.com.br")).isTrue();
		assertThat(Formatos.email("joana@")).isFalse();
	}

	@Test
	void rn10_diasPorExtensoComoNa014a() {
		assertThat(Formatos.diasPorExtenso(List.of(1, 2, 3, 4, 5, 6, 7))).isEqualTo("todos os dias");
		assertThat(Formatos.diasPorExtenso(List.of(5, 4, 3, 2, 1))).isEqualTo("segunda a sexta");
		assertThat(Formatos.diasPorExtenso(List.of(1, 2, 3, 4, 5, 6))).isEqualTo("segunda a sábado");
		assertThat(Formatos.diasPorExtenso(List.of(1, 3, 5))).isEqualTo("segunda, quarta e sexta");
		assertThat(Formatos.diasPorExtenso(List.of(7))).isEqualTo("domingo");
		assertThat(Formatos.tiposEmTexto(Set.of("van", "micro"))).isEqualTo("micro ou van");
		assertThat(Formatos.tiposEmTexto(Set.of())).isNull();
	}

	@Test
	void rn13_proximoReajusteEDataBase() {
		LocalDate hoje = LocalDate.of(2026, 10, 14);
		assertThat(Formatos.proximoReajuste("01/03", LocalDate.of(2024, 3, 1), hoje)).isEqualTo("2027-03-01");
		assertThat(Formatos.proximoReajuste("01/11", LocalDate.of(2026, 11, 1), hoje)).isEqualTo("2027-11-01");
		assertThat(Formatos.proximoReajuste("01/11", LocalDate.of(2025, 11, 1), hoje)).isEqualTo("2026-11-01");
		assertThat(Formatos.dataBase("29/02")).isEmpty();
		assertThat(Formatos.dataBase("31/04")).isEmpty();
		assertThat(Formatos.dataBase("1/3")).isEmpty();
		assertThat(Formatos.dataBase("28/02")).isPresent();
	}

}
