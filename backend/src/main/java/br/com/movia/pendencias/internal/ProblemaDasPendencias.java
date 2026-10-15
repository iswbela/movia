package br.com.movia.pendencias.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa de uma ação na pendência, convertida em {@code ProblemDetail} pt-BR (demanda 016b). */
class ProblemaDasPendencias extends RuntimeException {

	static final String CORRIJA_OS_CAMPOS = "Corrija os campos marcados para continuar.";
	static final String ALTERADA_POR_OUTRA_PESSOA = "Este aviso foi alterado por outra pessoa. Os dados foram atualizados.";

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDasPendencias(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com o erro de cada campo (RN-7). Com um erro só, ele também é o título. */
	static ProblemaDasPendencias camposInvalidos(Map<String, String> erros) {
		String titulo = erros.size() == 1 ? erros.values().iterator().next() : CORRIJA_OS_CAMPOS;
		return new ProblemaDasPendencias(HttpStatus.UNPROCESSABLE_CONTENT, titulo, Map.copyOf(erros));
	}

	/** Também para o id de outra empresa e, para a manutenção, a pendência de motorista (RN-15). */
	static ProblemaDasPendencias naoEncontrada() {
		return new ProblemaDasPendencias(HttpStatus.NOT_FOUND, "Aviso não encontrado.", Map.of());
	}

	/** O ônibus ou o motorista de outra empresa, inexistente ou, para a manutenção, o motorista (RN-7). */
	static ProblemaDasPendencias alvoNaoEncontrado() {
		return new ProblemaDasPendencias(HttpStatus.NOT_FOUND, "Ônibus ou motorista não encontrado.", Map.of());
	}

	/** 409 do aviso resolvido ou cancelado (016c, RN-10). */
	static ProblemaDasPendencias encerrada(String mensagem) {
		return new ProblemaDasPendencias(HttpStatus.CONFLICT, mensagem, Map.of());
	}

	/** "Conferir agora" que falhou (017b, RN-17): 503, para a tela pedir uma nova tentativa. */
	static ProblemaDasPendencias conferenciaFalhou() {
		return new ProblemaDasPendencias(HttpStatus.SERVICE_UNAVAILABLE,
				"Não foi possível conferir agora. Tente de novo em alguns minutos.", Map.of());
	}

	/** 409 da edição simultânea (RN-9). */
	static ProblemaDasPendencias alteradaPorOutraPessoa() {
		return new ProblemaDasPendencias(HttpStatus.CONFLICT, ALTERADA_POR_OUTRA_PESSOA, Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
