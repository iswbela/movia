package br.com.movia.teste;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Base dos testes que sobem a aplicação contra o Postgres real de {@link PostgresDeTeste}.
 */
@SpringBootTest
public abstract class TesteIntegrado {

	/**
	 * Segredo do resumo dos e-mails nas tentativas de login (021-b, RN-7), fictício e usado só nos
	 * testes. Fora deles, o segredo vem da variável {@code MOVIA_LOGIN_SEGREDO}.
	 */
	public static final String SEGREDO_DO_LOGIN = "segredo-ficticio-dos-testes-do-movia-0001";

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		PostgresDeTeste.registrar(registro);
		registro.add("movia.login.segredo", () -> SEGREDO_DO_LOGIN);
		ArmazenamentoDeTeste.registrar(registro);
	}

}
