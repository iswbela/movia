package br.com.movia.empresas.internal;

import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Bloqueio por tentativas erradas de login (RN-3 da demanda 021). Vale para todo o Movia, não por
 * empresa, porque o usuário é global (ADR-016).
 *
 * @param limiteDeFalhas falhas seguidas no mesmo e-mail que bloqueiam a entrada com ele
 * @param bloqueio quanto tempo a entrada com o e-mail fica bloqueada
 */
@ConfigurationProperties("movia.login")
public record ConfiguracaoDoLogin(@DefaultValue("5") int limiteDeFalhas, @DefaultValue("15m") Duration bloqueio) {

	public ConfiguracaoDoLogin {
		if (limiteDeFalhas < 1) {
			throw new IllegalArgumentException("movia.login.limite-de-falhas precisa ser pelo menos 1");
		}
		if (bloqueio.toSeconds() < 1) {
			throw new IllegalArgumentException("movia.login.bloqueio precisa ser de pelo menos 1 segundo");
		}
	}

}
