package br.com.movia.empresas.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Contagem de falhas de login por e-mail informado e bloqueio temporário (demandas 021 e 021-b),
 * pelas funções privilegiadas da migração V15. A tabela é global e fechada para a aplicação
 * (ADR-022 e ADR-023). O segredo do resumo dos e-mails vai em cada chamada, como parâmetro, e nunca
 * para o log.
 */
@Component
@EnableConfigurationProperties(ConfiguracaoDoLogin.class)
class TentativasDeLogin {

	private static final Logger log = LoggerFactory.getLogger(TentativasDeLogin.class);

	/**
	 * Resultado de uma falha registrada.
	 *
	 * @param fimDoBloqueio fim do bloqueio do e-mail, ou nulo se ele não está bloqueado
	 * @param bloqueou se esta falha foi a que completou o limite e começou o bloqueio
	 */
	record Falha(Instant fimDoBloqueio, boolean bloqueou) {
	}

	private final JdbcClient jdbc;
	private final ConfiguracaoDoLogin config;
	private final Clock relogio;

	TentativasDeLogin(JdbcClient jdbc, ConfiguracaoDoLogin config, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.config = config;
		this.relogio = relogio.orElse(Clock.systemUTC());
	}

	Instant agora() {
		return relogio.instant();
	}

	/** Fim do bloqueio do e-mail, se ele estiver bloqueado em {@code agora} (RN-6). */
	Optional<Instant> fimDoBloqueio(String email, Instant agora) {
		return jdbc.sql("""
				select fim from (select movia.fim_do_bloqueio_de_login(?, ?, ?) as fim) b where fim is not null""")
			.params(email, config.segredo(), utc(agora))
			.query((rs, i) -> rs.getObject(1, OffsetDateTime.class).toInstant())
			.optional();
	}

	/**
	 * Conta uma falha; a que completa o limite já bloqueia (RN-3 e RN-5 da 021). Uma falha mais de uma
	 * janela depois da anterior recomeça a contagem (RN-1 da 021-b).
	 */
	Falha registrarFalha(String email, Instant agora) {
		return jdbc.sql("""
				select fim_do_bloqueio, bloqueou
				  from movia.registrar_falha_de_login(?, ?, ?, ?, make_interval(secs => ?), make_interval(secs => ?))""")
			.params(email, config.segredo(), utc(agora), config.limiteDeFalhas(), config.bloqueio().toSeconds(),
					config.janela().toSeconds())
			.query((rs, i) -> {
				OffsetDateTime fim = rs.getObject(1, OffsetDateTime.class);
				return new Falha(fim != null ? fim.toInstant() : null, rs.getBoolean(2));
			})
			.single();
	}

	/**
	 * Senha certa (RN-4 e RN-6): zera as falhas, a menos que o e-mail já esteja bloqueado, o que
	 * acontece quando falhas em paralelo completam o limite enquanto esta senha era conferida. Nesse
	 * caso devolve o fim do bloqueio e não apaga nada.
	 */
	Optional<Instant> confirmarSenhaCerta(String email, Instant agora) {
		return jdbc.sql("""
				select fim from (select movia.confirmar_senha_certa(?, ?, ?) as fim) b where fim is not null""")
			.params(email, config.segredo(), utc(agora))
			.query((rs, i) -> rs.getObject(1, OffsetDateTime.class).toInstant())
			.optional();
	}

	/**
	 * Encerra o bloqueio e zera as falhas de um e-mail, com ou sem conta (RN-10 a RN-13 da 021-b). A
	 * demanda 009 chama este método quando o administrador define uma senha provisória. Não mexe na
	 * senha, na conta, nos vínculos nem nas sessões abertas, e nenhuma rota da API o expõe.
	 *
	 * @return se havia falhas ou bloqueio para o e-mail
	 */
	boolean encerrarBloqueio(String email) {
		boolean havia = jdbc.sql("select movia.encerrar_bloqueio_de_login(?, ?)")
			.params(email, config.segredo())
			.query(Boolean.class)
			.single();
		log.info("Tentativas de login zeradas para {}", SessaoController.mascarar(email));
		return havia;
	}

	/**
	 * Tira os bloqueios vencidos, que já não guardam falhas pendentes, e as falhas sem bloqueio mais
	 * antigas que a janela (RN-4 da 021-b), que já não contariam.
	 */
	@Scheduled(cron = "${movia.login.limpeza:0 17 * * * *}")
	void limparTentativasAntigas() {
		int apagadas = jdbc.sql("select movia.limpar_tentativas_de_login(?, make_interval(secs => ?))")
			.params(utc(agora()), config.janela().toSeconds())
			.query(Integer.class)
			.single();
		if (apagadas > 0) {
			log.debug("{} registro(s) antigo(s) de tentativas de login removido(s)", apagadas);
		}
	}

	private static OffsetDateTime utc(Instant instante) {
		return instante.atOffset(ZoneOffset.UTC);
	}

}
