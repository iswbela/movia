package br.com.movia.empresas.internal;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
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
		String nome = jdbc.sql("select movia.nome_do_usuario(?)")
			.param(usuario)
			.query((rs, linha) -> Optional.ofNullable(rs.getString(1)))
			.single()
			.orElse("Usuário removido");
		eventos.publishEvent(new AcessoNaEmpresa(AcessoNaEmpresa.Tipo.SESSAO_EXPIRADA, empresa, usuario, nome, null,
				Instant.ofEpochMilli(sessao.expiryTime())));
	}

}
