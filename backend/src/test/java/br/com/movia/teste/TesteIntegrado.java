package br.com.movia.teste;

import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * Base dos testes que sobem a aplicação contra o Postgres real de {@link PostgresDeTeste}.
 */
@SpringBootTest
public abstract class TesteIntegrado {

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		PostgresDeTeste.registrar(registro);
		ArmazenamentoDeTeste.registrar(registro);
	}

}
