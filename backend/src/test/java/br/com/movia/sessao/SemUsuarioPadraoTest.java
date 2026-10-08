package br.com.movia.sessao;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;

import br.com.movia.teste.TesteIntegrado;

/** O Spring Boot não cria o usuário padrão em memória: o login é só o do SessaoController. */
class SemUsuarioPadraoTest extends TesteIntegrado {

	@Autowired
	ApplicationContext contexto;

	@Test
	void naoExisteUsuarioEmMemoria() {
		assertThat(contexto.getBeanNamesForType(InMemoryUserDetailsManager.class)).isEmpty();
		assertThat(contexto.getBeanNamesForType(UserDetailsService.class)).isEmpty();
	}

}
