package br.com.movia.ponto.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import org.junit.jupiter.api.Test;

/** A leitura do AFD (demanda 047a, RN-2 e CA-9), sem banco. */
class LeitorDeAfdTest {

	static final String CABECALHO_671 = "000000000" + "1" + "1" + "12345678000190" + " ".repeat(14)
			+ "EMPRESA FICTICIA" + " ".repeat(150 - 16) + "00004004330003048" + "2026-09-012026-09-30"
			+ "2026-10-03T08:12:00-0300" + "003" + "1" + "98765432000110" + " ".repeat(30) + "0000";

	static final String CABECALHO_1510 = "000000000" + "1" + "1" + "12345678000190" + "0".repeat(12)
			+ " ".repeat(150) + "00000000000000123" + "01092026" + "30092026" + "03102026" + "0812";

	static byte[] arquivo(String... linhas) {
		return (String.join("\r\n", linhas) + "\r\n").getBytes(StandardCharsets.ISO_8859_1);
	}

	@Test
	void rn2_tipo7DaPortaria671_comSerieDoRelogioECpf() {
		LeitorDeAfd.Arquivo a = LeitorDeAfd.ler(arquivo(CABECALHO_671,
				"0000000017" + "2026-09-01T04:50:00-0300" + "012345678900" + "2026-09-01T04:50:00-0300" + "01" + "0"
						+ "0".repeat(64),
				"999999999" + "0".repeat(55) + "9"));
		assertThat(a.serie()).isEqualTo("00004004330003048");
		assertThat(a.marcacoes()).singleElement().satisfies(m -> {
			assertThat(m.nsr()).isEqualTo(1);
			assertThat(m.cpf()).isEqualTo("12345678900");
			assertThat(m.quando()).isEqualTo(Instant.parse("2026-09-01T07:50:00Z"));
		});
	}

	@Test
	void rn2_tipo3_nosDoisLayouts() {
		LeitorDeAfd.Arquivo novo = LeitorDeAfd.ler(arquivo(CABECALHO_671,
				"0000000023" + "2026-09-01T17:05:00-0300" + "012345678900" + "ABCD"));
		assertThat(novo.marcacoes()).singleElement()
			.satisfies(m -> assertThat(m.quando()).isEqualTo(Instant.parse("2026-09-01T20:05:00Z")));
		LeitorDeAfd.Arquivo antigo = LeitorDeAfd.ler(arquivo(CABECALHO_1510, "0000000033" + "010920261705"
				+ "012345678900"));
		assertThat(antigo.serie()).isEqualTo("00000000000000123");
		assertThat(antigo.marcacoes()).singleElement().satisfies(m -> {
			assertThat(m.nsr()).isEqualTo(3);
			assertThat(m.cpf()).isEqualTo("12345678900");
			assertThat(m.quando()).isEqualTo(Instant.parse("2026-09-01T20:05:00Z"));
		});
	}

	@Test
	void rn2_ignoraOsOutrosTipos() {
		LeitorDeAfd.Arquivo a = LeitorDeAfd.ler(arquivo(CABECALHO_671, "0000000012" + "x".repeat(100),
				"0000000024" + "x".repeat(40), "999999999" + "0".repeat(55) + "9", "ASSINATURA_DIGITAL_EM_ARQUIVO_P7S"));
		assertThat(a.marcacoes()).isEmpty();
	}

	@Test
	void ca9_arquivoQueNaoEAfd_eRecusado() {
		assertThatThrownBy(() -> LeitorDeAfd.ler(arquivo("nome;cpf;hora", "Fulano;123;08:00")))
			.isInstanceOf(LeitorDeAfd.Invalido.class);
		assertThatThrownBy(() -> LeitorDeAfd.ler(arquivo(CABECALHO_671, "0000000017" + "ontem de manhã")))
			.isInstanceOf(LeitorDeAfd.Invalido.class);
		assertThatThrownBy(() -> LeitorDeAfd.ler(new byte[] { 'P', 'K', 3, 4, 0, 0 }))
			.isInstanceOf(LeitorDeAfd.Invalido.class);
		assertThatThrownBy(() -> LeitorDeAfd.ler(arquivo("", "  "))).isInstanceOf(LeitorDeAfd.Invalido.class);
	}

	@Test
	void rn9_cpfMascarado() {
		assertThat(LeitorDeAfd.mascarar("12345678900")).isEqualTo("***.***.*89-00");
	}

}
