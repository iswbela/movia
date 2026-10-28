package br.com.movia.empresas.internal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.AcessoDasContas;
import br.com.movia.empresas.AcessoNaEmpresa;

/**
 * Sessões pela tabela do Spring Session (V3) e bloqueio pelas funções da V15. A coluna
 * principal_name traz o id da conta, ou {@code usuario:empresa} depois de escolhida a empresa
 * ({@code UsuarioLogado.getName()}).
 */
@Component
class AcessoDasContasJdbc implements AcessoDasContas {

	private final JdbcClient jdbc;
	private final TentativasDeLogin tentativas;
	private final ApplicationEventPublisher eventos;

	AcessoDasContasJdbc(JdbcClient jdbc, TentativasDeLogin tentativas, ApplicationEventPublisher eventos) {
		this.jdbc = jdbc;
		this.tentativas = tentativas;
		this.eventos = eventos;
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
	public int encerrarSessoesDaEmpresa(UUID empresaId) {
		List<String> encerradas = jdbc
			.sql("delete from movia.spring_session where principal_name like ? returning principal_name")
			.param("%:" + empresaId)
			.query(String.class)
			.list();
		Instant agora = Instant.now();
		for (String principal : encerradas) {
			UUID usuario = UUID.fromString(principal.substring(0, principal.indexOf(':')));
			LimpezaDeSessoes.Autor autor = jdbc.sql("select nome, admin_sistema from movia.autor_da_sessao(?)")
				.param(usuario)
				.query(LimpezaDeSessoes.Autor.class)
				.optional()
				.orElse(new LimpezaDeSessoes.Autor("Usuário removido", false));
			eventos.publishEvent(new AcessoNaEmpresa(AcessoNaEmpresa.Tipo.SESSAO_EXPIRADA, empresaId, usuario,
					autor.nome(), null, autor.adminSistema(), agora));
		}
		return encerradas.size();
	}

	@Override
	public void encerrarBloqueioDeLogin(String email) {
		tentativas.encerrarBloqueio(email);
	}

}
