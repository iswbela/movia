package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashSet;
import java.util.Set;

import org.junit.jupiter.api.Test;

/** RN-15 e CA-8 da 008: 12 caracteres, letras e números, sem os que se confundem. */
class SenhaProvisoriaTest {

	@Test
	void ca8_dozeCaracteresComLetrasENumerosSemOsQueSeConfundem() {
		Set<String> geradas = new HashSet<>();
		for (int i = 0; i < 2000; i++) {
			String senha = SenhaProvisoria.gerar();
			assertThat(senha).hasSize(12)
				.matches("[A-Za-z0-9]+")
				.doesNotContain("0", "O", "1", "l", "I")
				.containsPattern("[0-9]")
				.containsPattern("[A-Za-z]");
			geradas.add(senha);
		}
		assertThat(geradas).hasSize(2000);
	}

}
