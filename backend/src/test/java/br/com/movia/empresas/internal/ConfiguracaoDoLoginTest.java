package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

/**
 * Janela e segredo do login (RN-3 e RN-7 da 021-b): os valores ligados como no backend de verdade,
 * a partir das propriedades, e os inválidos impedem a subida com uma mensagem que cita o nome.
 */
class ConfiguracaoDoLoginTest {

	/** 32 caracteres: o mínimo aceito. */
	static final String SEGREDO_32 = "segredo-ficticio-com-32-letras-x";

	/** 31 caracteres: um a menos que o mínimo. */
	static final String SEGREDO_31 = "segredo-ficticio-com-31-letras!";

	@Configuration(proxyBeanMethods = false)
	@EnableConfigurationProperties(ConfiguracaoDoLogin.class)
	static class SoAConfiguracao {

	}

	final ApplicationContextRunner contexto = new ApplicationContextRunner().withUserConfiguration(SoAConfiguracao.class);

	static String mensagens(Throwable erro) {
		List<String> todas = new ArrayList<>();
		for (Throwable t = erro; t != null; t = t.getCause()) {
			todas.add(String.valueOf(t.getMessage()));
		}
		return String.join(" | ", todas);
	}

	@Test
	void ca5_aJanelaVemDaPropriedadeEOsValoresDa021Continuam() {
		assertThat(SEGREDO_32).hasSize(32);
		contexto.withPropertyValues("movia.login.segredo=" + SEGREDO_32, "movia.login.janela=1m").run(ctx -> {
			ConfiguracaoDoLogin config = ctx.getBean(ConfiguracaoDoLogin.class);
			assertThat(config.janela()).isEqualTo(Duration.ofMinutes(1));
			assertThat(config.limiteDeFalhas()).isEqualTo(5);
			assertThat(config.bloqueio()).isEqualTo(Duration.ofMinutes(15));
		});
	}

	/** Sem configuração, a janela é a do application.yml: 24 horas (os CA-1 e CA-2 provam o efeito). */
	@ParameterizedTest(name = "janela = \"{0}\"")
	@ValueSource(strings = { "0", "-1h", "abc", "" })
	void ca5_janelaZeroNegativaVaziaOuQueNaoEhDuracaoImpedeASubida(String janela) {
		contexto.withPropertyValues("movia.login.segredo=" + SEGREDO_32, "movia.login.janela=" + janela).run(ctx -> {
			assertThat(ctx).hasFailed();
			assertThat(mensagens(ctx.getStartupFailure())).contains("movia.login.janela");
		});
	}

	@Test
	void ca10_semOSegredoOBackendNaoSobeEAMensagemCitaAVariavel() {
		contexto.withPropertyValues("movia.login.janela=24h").run(ctx -> {
			assertThat(ctx).hasFailed();
			assertThat(mensagens(ctx.getStartupFailure())).contains("MOVIA_LOGIN_SEGREDO");
		});
		// Como no application.yml sem a variável definida: o valor chega sem resolver.
		contexto.withPropertyValues("movia.login.janela=24h", "movia.login.segredo=${MOVIA_LOGIN_SEGREDO_AUSENTE}")
			.run(ctx -> {
				assertThat(ctx).hasFailed();
				assertThat(mensagens(ctx.getStartupFailure())).contains("MOVIA_LOGIN_SEGREDO");
			});
		contexto.withPropertyValues("movia.login.janela=24h", "movia.login.segredo=   ").run(ctx -> {
			assertThat(ctx).hasFailed();
			assertThat(mensagens(ctx.getStartupFailure())).contains("MOVIA_LOGIN_SEGREDO");
		});
	}

	@Test
	void ca10_segredoCom31CaracteresNaoSobeENaoApareceNaMensagem() {
		assertThat(SEGREDO_31).hasSize(31);
		contexto.withPropertyValues("movia.login.janela=24h", "movia.login.segredo=" + SEGREDO_31).run(ctx -> {
			assertThat(ctx).hasFailed();
			String mensagens = mensagens(ctx.getStartupFailure());
			assertThat(mensagens).contains("MOVIA_LOGIN_SEGREDO").contains("32").doesNotContain(SEGREDO_31);
		});
		contexto.withPropertyValues("movia.login.janela=24h", "movia.login.segredo=" + SEGREDO_32)
			.run(ctx -> assertThat(ctx.getBean(ConfiguracaoDoLogin.class).segredo()).isEqualTo(SEGREDO_32));
	}

	@Test
	void ca10_segredoConfereCaracteresComoOBanco() {
		// 16 emojis: 32 unidades UTF-16, mas 16 caracteres para o length() do Postgres.
		String emojis = "🚌".repeat(16);
		assertThat(emojis).hasSize(32);
		assertThatThrownBy(() -> new ConfiguracaoDoLogin(5, Duration.ofMinutes(15), Duration.ofHours(24), emojis))
			.isInstanceOf(IllegalArgumentException.class)
			.hasMessageContaining("32");

		String comAcentos = "ç".repeat(32);
		assertThat(new ConfiguracaoDoLogin(5, Duration.ofMinutes(15), Duration.ofHours(24), comAcentos).segredo())
			.isEqualTo(comAcentos);
	}

	@Test
	void ca10_oSegredoNaoApareceNaDescricaoDaConfiguracao() {
		ConfiguracaoDoLogin config = new ConfiguracaoDoLogin(5, Duration.ofMinutes(15), Duration.ofHours(24), SEGREDO_32);
		assertThat(config.toString()).doesNotContain(SEGREDO_32).contains("segredo=***");
	}

	@Test
	void ca10_oApplicationYmlLeOSegredoDaVariavelSemValorPadrao() throws IOException {
		List<String> linhas = Files.readAllLines(Path.of("src/main/resources/application.yml"));
		assertThat(linhas).anyMatch(l -> l.trim().equals("segredo: ${MOVIA_LOGIN_SEGREDO}"));
		assertThat(linhas).noneMatch(l -> l.contains("MOVIA_LOGIN_SEGREDO:"));
		assertThat(linhas).anyMatch(l -> l.trim().equals("janela: ${MOVIA_LOGIN_JANELA:24h}"));
	}

}
