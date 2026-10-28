package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.AcessosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 050a, CA-10: os perfis, as permissões dos perfis e os perfis dos vínculos de A não aparecem no contexto de
 * B, nem por query nativa nem pela leitura do acesso; sem contexto, nada aparece.
 */
class PerfisIsolamentoTest extends TesteIntegrado {

	@Autowired
	JdbcClient jdbc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	AcessosDaEmpresa acessos;

	@Test
	void ca10_noContextoDeBSoAparecemOsPerfisEOsVinculosDeB() {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		String sufixo = UUID.randomUUID().toString().substring(0, 8);
		UUID usuario = BancoComoDono.criarUsuario("Nas duas", "perfis." + sufixo + "@exemplo.com.br", "x", true);
		BancoComoDono.vincular(a, usuario, "diretor", true);
		BancoComoDono.vincular(b, usuario, "manutencao", true);

		EmpresaContexto.executarComo(b, () -> transacao.executeWithoutResult(s -> {
			assertThat(jdbc.sql("select distinct empresa_id from movia.perfil").query(UUID.class).list()).containsOnly(b);
			assertThat(jdbc.sql("select distinct empresa_id from movia.perfil_permissao").query(UUID.class).list())
				.containsOnly(b);
			assertThat(jdbc.sql("select distinct empresa_id from movia.vinculo_perfil").query(UUID.class).list())
				.containsOnly(b);
			// O vínculo de A (diretor) não vaza: no contexto de B, a pessoa é só da manutenção.
			Acesso acesso = acessos.daPessoa(usuario, false);
			assertThat(acesso.perfis()).extracting(Acesso.PerfilDoAcesso::codigo).containsExactly("manutencao");
		}));

		// Sem contexto, nenhum perfil e nenhum acesso (falha fechada).
		List<UUID> semContexto = transacao.execute(s -> jdbc.sql("select id from movia.perfil").query(UUID.class).list());
		assertThat(semContexto).isEmpty();
		assertThat(acessos.daPessoa(usuario, false)).isEqualTo(Acesso.NENHUM);
	}

	@Test
	void ca10_bNaoGravaPerfilNemVinculoDeA() {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		Throwable erro = org.assertj.core.api.Assertions.catchThrowable(() -> EmpresaContexto.executarComo(b,
				() -> transacao.executeWithoutResult(s -> jdbc
					.sql("insert into movia.perfil (id, empresa_id, codigo, nome, ordem) values (?, ?, 'intruso', 'Intruso', 9)")
					.params(UUID.randomUUID(), a)
					.update())));
		assertThat(erro).hasStackTraceContaining("row-level security");
	}

}
