package br.com.movia.notificacoes.internal;

import java.time.Duration;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * O resumo diário (020, RN-8 a RN-10). Vale para todo o Movia, igual para todas as empresas. Valores inválidos
 * impedem o backend de subir.
 *
 * @param hora "HH:mm" em São Paulo ({@code MOVIA_RESUMO_HORA}, padrão 05:00)
 * @param janela até quando, depois da hora, o envio é tentado de novo (padrão 2h: até as 07:00)
 * @param intervalo entre as tentativas (padrão 15m)
 * @param segredo segredo do código do link público (variável {@code MOVIA_RESUMO_SEGREDO}, sem valor padrão, com 32
 *        caracteres ou mais); nunca aparece em log nem em {@link #toString()}
 * @param enderecoDoFront endereço do frontend nos links do e-mail ({@code MOVIA_FRONT_ENDERECO})
 * @param enviarAoSubir só no perfil local: gera e envia o resumo do dia ao subir, fora do horário, para testar
 */
@ConfigurationProperties("movia.resumo")
public record ConfiguracaoDoResumo(String hora, Duration janela, Duration intervalo, String segredo,
		String enderecoDoFront, boolean enviarAoSubir) {

	/** Nome da variável de ambiente do segredo, citado nas mensagens de erro. */
	static final String VARIAVEL_DO_SEGREDO = "MOVIA_RESUMO_SEGREDO";

	static final int TAMANHO_MINIMO_DO_SEGREDO = 32;

	public ConfiguracaoDoResumo {
		if (segredo == null || segredo.isBlank() || segredo.startsWith("${")) {
			throw new IllegalArgumentException("Defina a variável de ambiente " + VARIAVEL_DO_SEGREDO
					+ " (movia.resumo.segredo), com pelo menos " + TAMANHO_MINIMO_DO_SEGREDO + " caracteres");
		}
		if (segredo.codePointCount(0, segredo.length()) < TAMANHO_MINIMO_DO_SEGREDO) {
			throw new IllegalArgumentException(VARIAVEL_DO_SEGREDO + " (movia.resumo.segredo) precisa ter pelo menos "
					+ TAMANHO_MINIMO_DO_SEGREDO + " caracteres");
		}
		horaDoResumo(hora);
		if (janela == null || janela.toMinutes() < 1) {
			throw new IllegalArgumentException("movia.resumo.janela precisa ser de pelo menos 1 minuto, como 2h");
		}
		if (intervalo == null || intervalo.toMinutes() < 1) {
			throw new IllegalArgumentException("movia.resumo.intervalo precisa ser de pelo menos 1 minuto, como 15m");
		}
		if (enderecoDoFront == null || !enderecoDoFront.matches("https?://[^ ]+")) {
			throw new IllegalArgumentException(
					"movia.resumo.endereco-do-front (MOVIA_FRONT_ENDERECO) precisa ser um endereço http ou https");
		}
		enderecoDoFront = enderecoDoFront.replaceAll("/+$", "");
	}

	LocalTime horaDoDia() {
		return horaDoResumo(hora);
	}

	private static LocalTime horaDoResumo(String hora) {
		try {
			return LocalTime.parse(hora == null ? "" : hora.strip());
		}
		catch (DateTimeParseException e) {
			throw new IllegalArgumentException("movia.resumo.hora (MOVIA_RESUMO_HORA) precisa ser HH:mm, como 05:00");
		}
	}

	/** Sem o segredo: o objeto pode aparecer em mensagens de erro e no log. */
	@Override
	public String toString() {
		return "ConfiguracaoDoResumo[hora=" + hora + ", janela=" + janela + ", intervalo=" + intervalo
				+ ", segredo=***, enderecoDoFront=" + enderecoDoFront + ", enviarAoSubir=" + enviarAoSubir + "]";
	}

}
