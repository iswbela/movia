package br.com.movia.isolamento;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.TesteIntegrado;

/** CA-10: com uma única conexão no pool, o contexto de A não vaza para a transação seguinte. */
@TestPropertySource(properties = "spring.datasource.hikari.maximum-pool-size=1")
class PoolDeConexoesTest extends TesteIntegrado {

	@Autowired
	AmostraRepository amostras;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Test
	void ca10_contextoNaoVazaPelaConexaoReaproveitada() {
		CenarioDeIsolamento cenario = CenarioDeIsolamento.criar(amostras, transacao);

		String pidEmA = EmpresaContexto.executarComo(cenario.empresaA(), () -> transacao.execute(s -> {
			assertThat(amostras.findAll()).isNotEmpty();
			return jdbc.sql("select pg_backend_pid()::text").query(String.class).single();
		}));

		transacao.executeWithoutResult(s -> {
			assertThat(jdbc.sql("select pg_backend_pid()::text").query(String.class).single())
				.as("a mesma conexão física foi reaproveitada")
				.isEqualTo(pidEmA);
			assertThat(amostras.findAll()).isEmpty();
			assertThat(jdbc.sql("select movia.empresa_atual() is null").query(Boolean.class).single()).isTrue();
		});

		assertThat(jdbc.sql("select count(*) from movia.amostra").query(Long.class).single())
			.as("fora de transação também não há contexto")
			.isZero();
	}

}
