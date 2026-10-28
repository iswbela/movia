package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;

import java.sql.Connection;
import java.sql.Statement;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.AcessosDeTeste;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.TesteIntegrado;

/** RN-13 e CA-14 da 008: a conta e todos os vínculos entram juntos, ou nada entra. */
class CadastroTudoOuNadaTest extends TesteIntegrado {

	@Autowired
	ServicoDeUsuarios servico;

	@Autowired
	Vinculos vinculos;

	@Autowired
	TrocaDeEmpresa outraEmpresa;

	@Autowired
	TransactionTemplate transacao;

	@AfterEach
	void limpar() {
		SecurityContextHolder.clearContext();
	}

	static void entrarComo(UUID empresa, boolean adminDoSistema) {
		UsuarioLogado usuario = new UsuarioLogado(UUID.randomUUID(), "Equipe Movia",
				new UsuarioLogado.EmpresaDaSessao(empresa, "TST", "Empresa de teste"), adminDoSistema,
				adminDoSistema ? AcessosDeTeste.adminMovia() : AcessosDeTeste.doPerfil("administrador"));
		SecurityContextHolder.getContext()
			.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(usuario, null, List.of()));
	}

	@Test
	void ca14_seOSegundoVinculoFalharNemAContaNemOPrimeiroVinculoFicam() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		entrarComo(a, true);
		String email = "bruna." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";

		// Falha simulada no banco: o vínculo com B é recusado; o com A é gravado antes dele.
		executarComoDono("""
				create function movia.falha_simulada_008() returns trigger language plpgsql as $$
				begin
				    if new.empresa_id = '%s' then raise exception 'falha simulada'; end if;
				    return new;
				end $$;
				create trigger falha_simulada_008 before insert on movia.vinculo
				    for each row execute function movia.falha_simulada_008();""".formatted(b));
		Throwable erro;
		try {
			erro = catchThrowable(() -> EmpresaContexto.executarComo(a,
					() -> servico.cadastrar(new ServicoDeUsuarios.Pedido("Bruna Quintela", email,
							List.of(new ServicoDeUsuarios.Acesso(a, "trafego"), new ServicoDeUsuarios.Acesso(b, "diretor"))))));
		}
		finally {
			executarComoDono("""
					drop trigger falha_simulada_008 on movia.vinculo;
					drop function movia.falha_simulada_008();""");
		}

		assertThat(erro).hasStackTraceContaining("falha simulada");
		assertThat(BancoComoDono.idDoUsuario(email)).isNull();
		assertThat(contarVinculos(a, b)).isZero();
	}

	@Test
	void aTrocaDeEmpresaRecusaEmpresaForaDoAcessoDaSessao() {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID inativa = BancoComoDono.criarEmpresa(false);

		// Admin da empresa: só a da sessão.
		entrarComo(a, false);
		Throwable erro = catchThrowable(() -> EmpresaContexto.executarComo(a,
				() -> transacao.executeWithoutResult(s -> outraEmpresa.executarNa(b, () -> vinculos.count()))));
		assertThat(erro).isInstanceOf(AccessDeniedException.class);
		long daPropria = EmpresaContexto.executarComo(a,
				() -> transacao.execute(s -> outraEmpresa.executarNa(a, () -> vinculos.count())));
		assertThat(daPropria).isZero();

		// Admin do sistema: qualquer empresa ativa, nunca uma inativa.
		entrarComo(a, true);
		Throwable naInativa = catchThrowable(() -> EmpresaContexto.executarComo(a,
				() -> transacao.executeWithoutResult(s -> outraEmpresa.executarNa(inativa, () -> vinculos.count()))));
		assertThat(naInativa).isInstanceOf(AccessDeniedException.class);

		// Fora de uma transação, a troca não acontece.
		assertThat(catchThrowable(() -> outraEmpresa.executarNa(a, () -> 1))).isInstanceOf(IllegalStateException.class);
	}

	@Test
	void depoisDaTrocaATransacaoVoltaParaAEmpresaDaSessao() {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		String sufixo = UUID.randomUUID().toString().substring(0, 8);
		UUID usuario = BancoComoDono.criarUsuario("Nas duas", "duas." + sufixo + "@exemplo.com.br", "x", true);
		BancoComoDono.vincular(a, usuario, "diretor", true);
		BancoComoDono.vincular(b, usuario, "trafego", true);
		entrarComo(a, true);

		List<UUID> depois = EmpresaContexto.executarComo(a, () -> transacao.execute(s -> {
			outraEmpresa.executarNa(b, () -> vinculos.count());
			return vinculos.findAll().stream().map(Vinculo::getEmpresaId).distinct().toList();
		}));

		assertThat(depois).containsExactly(a);
	}

	private long contarVinculos(UUID... empresas) {
		long total = 0;
		for (UUID empresa : empresas) {
			total += EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> vinculos.count()));
		}
		return total;
	}

	private static void executarComoDono(String sql) throws Exception {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement()) {
			st.execute(sql);
		}
	}

}
