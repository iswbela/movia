package br.com.movia;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;

/** CA-15: o build quebra se um módulo acessar o interior de outro. */
class ModulosTest {

	@Test
	void ca15_fronteirasEntreModulosSaoRespeitadas() {
		ApplicationModules.of(MoviaApplication.class).verify();
	}

}
