package br.com.movia.empresas.internal;

import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.AcessoDasContas;

/**
 * Sessões pela tabela do Spring Session (V3) e bloqueio pelas funções da V15. A coluna
 * principal_name traz o id da conta, ou {@code usuario:empresa} depois de escolhida a empresa
 * ({@code UsuarioLogado.getName()}).
 */
@Component
class AcessoDasContasJdbc implements AcessoDasContas {

	private final JdbcClient jdbc;
	private final TentativasDeLogin tentativas;

	AcessoDasContasJdbc(JdbcClient jdbc, TentativasDeLogin tentativas) {
		this.jdbc = jdbc;
		this.tentativas = tentativas;
	}

	@Override
	public int encerrarSessoes(UUID usuarioId) {
		String id = usuarioId.toString();
		return jdbc.sql("delete from movia.spring_session where principal_name = ? or principal_name like ?")
			.param(id)
			.param(id + ":%")
			.update();
	}

	@Override
	public int encerrarSessoesNaEmpresa(UUID usuarioId, UUID empresaId) {
		return jdbc.sql("delete from movia.spring_session where principal_name = ?")
			.param(usuarioId + ":" + empresaId)
			.update();
	}

	@Override
	public void encerrarBloqueioDeLogin(String email) {
		tentativas.encerrarBloqueio(email);
	}

}
