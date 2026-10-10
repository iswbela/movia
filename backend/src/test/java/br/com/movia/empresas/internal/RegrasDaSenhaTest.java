package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Regras da nova senha do primeiro acesso (009, RN-3 e CA-2), as mesmas da tela. */
class RegrasDaSenhaTest {

	@ParameterizedTest
	@CsvSource(nullValues = "nulo", value = {
			"nulo, nulo, Informe a nova senha",
			"'', '', Informe a nova senha",
			"abc123, abc123, 'Use pelo menos 8 caracteres, com letras e números.'",
			"abcdefgh, abcdefgh, 'Use pelo menos 8 caracteres, com letras e números.'",
			"12345678, 12345678, 'Use pelo menos 8 caracteres, com letras e números.'",
			"frota2026, frota2025, As senhas não são iguais.",
			"frota2026, nulo, As senhas não são iguais." })
	void ca2_recusaComAMensagemDaTela(String nova, String repeticao, String mensagem) {
		assertThat(RegrasDaSenha.recusa(nova, repeticao)).contains(mensagem);
	}

	@Test
	void ca2_maisDe128CaracteresERecusada() {
		String longa = "a1".repeat(64);
		assertThat(RegrasDaSenha.recusa(longa, longa)).isEmpty();
		assertThat(RegrasDaSenha.recusa(longa + "x", longa + "x")).contains("Use no máximo 128 caracteres.");
	}

	@Test
	void ca3_aceitaLetrasENumerosComOitoOuMais() {
		assertThat(RegrasDaSenha.recusa("frota2026", "frota2026")).isEmpty();
		assertThat(RegrasDaSenha.recusa("ônibus 2026", "ônibus 2026")).isEmpty();
	}

}
