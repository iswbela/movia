package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.TesteIntegrado;

/** 002 CA-30 e 008 CA-21: vínculos de A não aparecem no contexto de B, nem por repositório nem por query nativa. */
class VinculoIsolamentoTest extends TesteIntegrado {

	@Autowired
	Vinculos vinculos;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	TransactionTemplate transacao;

	@Test
	void ca30_noContextoDeBSoAparecemVinculosDeB() {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		String sufixo = UUID.randomUUID().toString().substring(0, 8);
		UUID usuario = BancoComoDono.criarUsuario("Nas duas", "duas." + sufixo + "@exemplo.com.br", "x", true);
		BancoComoDono.vincular(a, usuario, "diretor", true);
		BancoComoDono.vincular(b, usuario, "trafego", true);

		EmpresaContexto.executarComo(b, () -> transacao.executeWithoutResult(s -> {
			assertThat(vinculos.findAll()).extracting(Vinculo::getEmpresaId).containsOnly(b);
			List<UUID> nativos = jdbc.sql("select empresa_id from movia.vinculo").query(UUID.class).list();
			assertThat(nativos).containsOnly(b);
		}));
	}

	@Test
	void ca30_aAplicacaoNaoLeATabelaDeUsuarios() {
		UUID b = BancoComoDono.criarEmpresa(true);
		Throwable erro = org.assertj.core.api.Assertions.catchThrowable(() -> EmpresaContexto.executarComo(b,
				() -> transacao.executeWithoutResult(s -> jdbc.sql("select count(*) from movia.usuario")
					.query(Long.class)
					.single())));
		assertThat(erro).hasStackTraceContaining("permission denied");
	}

}
