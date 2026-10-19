package br.com.movia.notificacoes.internal;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * O servidor SMTP do resumo diário (020, RN-7), só por variáveis de ambiente ({@code MOVIA_SMTP_*}), sem valor real
 * no repositório. Sem endereço, o resumo fica desligado e a aplicação sobe normalmente (RN-8).
 *
 * @param endereco host do servidor ({@code MOVIA_SMTP_ENDERECO}); vazio desliga o resumo
 * @param seguranca {@code nenhuma}, {@code starttls} ou {@code ssl}
 * @param remetente "Movia &lt;nao-responda@exemplo.com.br&gt;"
 * @param senha nunca aparece em log nem em {@link #toString()}
 */
@ConfigurationProperties("movia.email")
public record ConfiguracaoDoEmail(String endereco, int porta, String usuario, String senha, String seguranca,
		String remetente) {

	public ConfiguracaoDoEmail {
		endereco = endereco == null ? "" : endereco.strip();
		seguranca = seguranca == null || seguranca.isBlank() ? "starttls" : seguranca.strip().toLowerCase();
		if (!seguranca.matches("nenhuma|starttls|ssl")) {
			throw new IllegalArgumentException(
					"movia.email.seguranca (MOVIA_SMTP_SEGURANCA) precisa ser nenhuma, starttls ou ssl");
		}
		if (!endereco.isEmpty() && (porta < 1 || porta > 65535)) {
			throw new IllegalArgumentException("movia.email.porta (MOVIA_SMTP_PORTA) precisa estar entre 1 e 65535");
		}
		if (!endereco.isEmpty() && (remetente == null || remetente.isBlank())) {
			throw new IllegalArgumentException("Defina o remetente do resumo (MOVIA_SMTP_REMETENTE)");
		}
	}

	boolean configurado() {
		return !endereco.isEmpty();
	}

	@Override
	public String toString() {
		return "ConfiguracaoDoEmail[endereco=" + endereco + ", porta=" + porta + ", usuario=" + usuario
				+ ", senha=***, seguranca=" + seguranca + ", remetente=" + remetente + "]";
	}

}
