package br.com.movia.notificacoes.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.context.annotation.Configuration;

/**
 * CA-10 da 020: o segredo do link é obrigatório (sem ele, ou com menos de 32 caracteres, o backend não sobe e a
 * mensagem cita a variável); sem endereço de SMTP, o resumo fica desligado e avisa uma vez, na subida.
 */
@ExtendWith(OutputCaptureExtension.class)
class ConfiguracaoDoResumoTest {

	static final String SEGREDO_32 = "segredo-ficticio-do-resumo-32-xx";
	static final String SEGREDO_31 = "segredo-ficticio-do-resumo-31-x";

	@Configuration(proxyBeanMethods = false)
	@EnableConfigurationProperties({ ConfiguracaoDoResumo.class, ConfiguracaoDoEmail.class })
	static class SoAConfiguracao {

	}

	final ApplicationContextRunner contexto = new ApplicationContextRunner().withUserConfiguration(SoAConfiguracao.class)
		.withPropertyValues("movia.resumo.hora=05:00", "movia.resumo.janela=2h", "movia.resumo.intervalo=15m",
				"movia.resumo.endereco-do-front=http://localhost:4200", "movia.email.porta=587");

	static String mensagens(Throwable erro) {
		List<String> todas = new ArrayList<>();
		for (Throwable t = erro; t != null; t = t.getCause()) {
			todas.add(String.valueOf(t.getMessage()));
		}
		return String.join(" | ", todas);
	}

	@Test
	void ca10_semOSegredoOuComMenosDe32_naoSobe_eAMensagemCitaAVariavel() {
		assertThat(SEGREDO_32).hasSize(32);
		assertThat(SEGREDO_31).hasSize(31);
		contexto.run(ctx -> {
			assertThat(ctx).hasFailed();
			assertThat(mensagens(ctx.getStartupFailure())).contains("MOVIA_RESUMO_SEGREDO");
		});
		contexto.withPropertyValues("movia.resumo.segredo=${MOVIA_RESUMO_SEGREDO_AUSENTE}").run(ctx -> {
			assertThat(ctx).hasFailed();
			assertThat(mensagens(ctx.getStartupFailure())).contains("MOVIA_RESUMO_SEGREDO");
		});
		contexto.withPropertyValues("movia.resumo.segredo=" + SEGREDO_31).run(ctx -> {
			assertThat(ctx).hasFailed();
			assertThat(mensagens(ctx.getStartupFailure())).contains("MOVIA_RESUMO_SEGREDO", "32")
				.doesNotContain(SEGREDO_31);
		});
		contexto.withPropertyValues("movia.resumo.segredo=" + SEGREDO_32).run(ctx -> {
			assertThat(ctx).hasNotFailed();
			ConfiguracaoDoResumo config = ctx.getBean(ConfiguracaoDoResumo.class);
			assertThat(config.toString()).doesNotContain(SEGREDO_32).contains("segredo=***");
			assertThat(config.horaDoDia()).hasToString("05:00");
			assertThat(ctx.getBean(ConfiguracaoDoEmail.class).configurado()).isFalse();
		});
	}

	@Test
	void ca10_oApplicationYmlLeOSegredoDaVariavelSemValorPadrao_eOSmtpSemValorReal() throws IOException {
		List<String> linhas = Files.readAllLines(Path.of("src/main/resources/application.yml"));
		assertThat(linhas).anyMatch(l -> l.trim().equals("segredo: ${MOVIA_RESUMO_SEGREDO}"));
		assertThat(linhas).noneMatch(l -> l.contains("MOVIA_RESUMO_SEGREDO:"));
		assertThat(linhas).anyMatch(l -> l.trim().equals("endereco: ${MOVIA_SMTP_ENDERECO:}"));
		assertThat(linhas).anyMatch(l -> l.trim().equals("senha: ${MOVIA_SMTP_SENHA:}"));
		assertThat(linhas).anyMatch(l -> l.trim().equals("hora: ${MOVIA_RESUMO_HORA:05:00}"));
	}

	@Test
	void ca10_semEnderecoDeSmtp_oResumoFicaDesligado_eAvisaNoLog(CapturedOutput saida) {
		CarteiroDoResumo carteiro = new CarteiroDoResumo(
				new ConfiguracaoDoEmail("", 587, "", "", "starttls", "Movia <nao-responda@exemplo.com.br>"));

		assertThat(carteiro.ligado()).isFalse();
		assertThat(saida.getAll()).contains("servidor de e-mail n");
		assertThat(CarteiroDoResumo.DESLIGADO).isEqualTo("Resumo diário desligado: servidor de e-mail não configurado.");
	}

	@Test
	void ca10_aSenhaDoSmtpNaoApareceNaDescricao() {
		ConfiguracaoDoEmail config = new ConfiguracaoDoEmail("smtp.exemplo.com.br", 587, "usuario",
				"senha-ficticia-do-smtp", "starttls", "Movia <nao-responda@exemplo.com.br>");
		assertThat(config.toString()).doesNotContain("senha-ficticia-do-smtp").contains("senha=***");
		assertThat(new ConfiguracaoDoResumo("05:00", Duration.ofHours(2), Duration.ofMinutes(15), SEGREDO_32,
				"http://localhost:4200/", false).enderecoDoFront()).isEqualTo("http://localhost:4200");
	}

}
