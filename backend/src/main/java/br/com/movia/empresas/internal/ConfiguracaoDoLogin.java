package br.com.movia.empresas.internal;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Bloqueio por tentativas erradas de login (RN-3 da demanda 021 e RN-3 e RN-7 da 021-b). Vale para
 * todo o Movia, não por empresa, porque o usuário é global (ADR-016). Valores inválidos impedem o
 * backend de subir.
 *
 * @param limiteDeFalhas falhas seguidas no mesmo e-mail que bloqueiam a entrada com ele
 * @param bloqueio quanto tempo a entrada com o e-mail fica bloqueada
 * @param janela tempo depois da última falha em que a próxima ainda conta como seguida. O padrão de
 * 24 horas fica no {@code application.yml} ({@code MOVIA_LOGIN_JANELA:24h}), e não aqui, para que um
 * valor vazio seja recusado em vez de virar o padrão
 * @param segredo segredo do resumo dos e-mails na tabela de tentativas (variável
 * {@code MOVIA_LOGIN_SEGREDO}, sem valor padrão); nunca aparece em log nem em {@link #toString()}
 */
@ConfigurationProperties("movia.login")
public record ConfiguracaoDoLogin(@DefaultValue("5") int limiteDeFalhas, @DefaultValue("15m") Duration bloqueio,
		Duration janela, String segredo) {

	/** Nome da variável de ambiente do segredo, citado nas mensagens de erro. */
	static final String VARIAVEL_DO_SEGREDO = "MOVIA_LOGIN_SEGREDO";

	static final int TAMANHO_MINIMO_DO_SEGREDO = 32;

	public ConfiguracaoDoLogin {
		if (limiteDeFalhas < 1) {
			throw new IllegalArgumentException("movia.login.limite-de-falhas precisa ser pelo menos 1");
		}
		if (bloqueio == null || bloqueio.toSeconds() < 1) {
			throw new IllegalArgumentException("movia.login.bloqueio precisa ser de pelo menos 1 segundo");
		}
		if (janela == null || janela.toSeconds() < 1) {
			throw new IllegalArgumentException("movia.login.janela (MOVIA_LOGIN_JANELA) precisa ser uma duração"
					+ " de pelo menos 1 segundo, como 24h");
		}
		// Sem a variável, o application.yml entrega o próprio "${MOVIA_LOGIN_SEGREDO}" sem resolver.
		if (segredo == null || segredo.isBlank() || segredo.startsWith("${")) {
			throw new IllegalArgumentException("Defina a variável de ambiente " + VARIAVEL_DO_SEGREDO
					+ " (movia.login.segredo), com pelo menos " + TAMANHO_MINIMO_DO_SEGREDO + " caracteres");
		}
		// Conta caracteres como o length() do banco: um emoji é 1, e não 2 unidades UTF-16.
		if (segredo.codePointCount(0, segredo.length()) < TAMANHO_MINIMO_DO_SEGREDO) {
			throw new IllegalArgumentException(VARIAVEL_DO_SEGREDO + " (movia.login.segredo) precisa ter pelo menos "
					+ TAMANHO_MINIMO_DO_SEGREDO + " caracteres");
		}
	}

	/** Sem o segredo: o objeto pode aparecer em mensagens de erro e no log. */
	@Override
	public String toString() {
		return "ConfiguracaoDoLogin[limiteDeFalhas=" + limiteDeFalhas + ", bloqueio=" + bloqueio + ", janela=" + janela
				+ ", segredo=***]";
	}

}
