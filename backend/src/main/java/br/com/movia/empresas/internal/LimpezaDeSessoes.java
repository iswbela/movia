package br.com.movia.empresas.internal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.AcessoNaEmpresa;

/**
 * Apaga as sessões expiradas e, para as que estavam numa empresa, publica o evento de sessão
 * expirada (RN-9 da demanda 003). Substitui a limpeza padrão do Spring Session
 * ({@code spring.session.jdbc.cleanup-cron = -}). A coluna principal_name traz
 * {@code usuario:empresa} (ver {@code UsuarioLogado.getName()}).
 */
@Component
class LimpezaDeSessoes {

	record Expirada(String primaryId, String principalName, long expiryTime) {
	}

	record Autor(String nome, boolean adminSistema) {
	}

	private final JdbcClient jdbc;
	private final ApplicationEventPublisher eventos;

	LimpezaDeSessoes(JdbcClient jdbc, ApplicationEventPublisher eventos) {
		this.jdbc = jdbc;
		this.eventos = eventos;
	}

	@Scheduled(cron = "${movia.sessao.limpeza:0 * * * * *}")
	void limpar() {
		long agora = Instant.now().toEpochMilli();
		List<Expirada> expiradas = jdbc
			.sql("select primary_id, principal_name, expiry_time from movia.spring_session where expiry_time < ?")
			.param(agora)
			.query(Expirada.class)
			.list();
		for (Expirada sessao : expiradas) {
			int apagadas = jdbc.sql("delete from movia.spring_session where primary_id = ? and expiry_time < ?")
				.param(sessao.primaryId())
				.param(agora)
				.update();
			if (apagadas == 1) {
				publicarSeEstavaNumaEmpresa(sessao);
			}
		}
	}

	private void publicarSeEstavaNumaEmpresa(Expirada sessao) {
		String principal = sessao.principalName();
		if (principal == null || !principal.contains(":")) {
			return;
		}
		UUID usuario = UUID.fromString(principal.substring(0, principal.indexOf(':')));
		UUID empresa = UUID.fromString(principal.substring(principal.indexOf(':') + 1));
		Autor autor = jdbc.sql("select nome, admin_sistema from movia.autor_da_sessao(?)")
			.param(usuario)
			.query(Autor.class)
			.optional()
			.orElse(new Autor("Usuário removido", false));
		eventos.publishEvent(new AcessoNaEmpresa(AcessoNaEmpresa.Tipo.SESSAO_EXPIRADA, empresa, usuario, autor.nome(),
				null, autor.adminSistema(), Instant.ofEpochMilli(sessao.expiryTime())));
	}

}
