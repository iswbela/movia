package br.com.movia;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

/**
 * O login é feito pelo SessaoController contra os usuários do banco, então o usuário padrão em
 * memória do Spring Boot (com senha gerada no log) não deve existir.
 */
@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)
public class MoviaApplication {

	public static void main(String[] args) {
		SpringApplication.run(MoviaApplication.class, args);
	}

}
