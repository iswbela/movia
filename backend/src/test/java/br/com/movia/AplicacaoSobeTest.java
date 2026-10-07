package br.com.movia;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.boot.health.contributor.Status;
import org.springframework.jdbc.core.simple.JdbcClient;

import br.com.movia.teste.TesteIntegrado;

/** CA-2: com o banco no ar, as migrações são aplicadas e a saúde responde UP. */
class AplicacaoSobeTest extends TesteIntegrado {

	@Autowired
	HealthEndpoint saude;

	@Autowired
	JdbcClient jdbc;

	@Test
	void ca2_aplicacaoSobeComMigracoesAplicadasESaudeUp() {
		assertThat(saude.health().getStatus()).isEqualTo(Status.UP);
		assertThat(jdbc.sql("select postgis_version()").query(String.class).single()).isNotBlank();
	}

}
