package br.com.movia.empresas.internal;

import java.io.IOException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.stereotype.Component;

/** 401 e 403 da camada de segurança em {@code ProblemDetail}, com mensagens em pt-BR. */
@Component
class RespostasDeSeguranca implements AuthenticationEntryPoint, AccessDeniedHandler {

	@Override
	public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException e)
			throws IOException {
		escrever(response, HttpStatus.UNAUTHORIZED, "Sua sessão terminou.", "Entre novamente.", request);
	}

	@Override
	public void handle(HttpServletRequest request, HttpServletResponse response, AccessDeniedException e)
			throws IOException {
		if (e instanceof CsrfException) {
			escrever(response, HttpStatus.FORBIDDEN, "Requisição recusada.", "Recarregue a página e tente novamente.",
					request);
			return;
		}
		escrever(response, HttpStatus.FORBIDDEN, "Seu perfil não tem acesso a esta área.", null, request);
	}

	static void escrever(HttpServletResponse response, HttpStatus status, String titulo, String detalhe,
			HttpServletRequest request) throws IOException {
		response.setStatus(status.value());
		response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
		response.setCharacterEncoding("UTF-8");
		StringBuilder json = new StringBuilder("{\"type\":\"about:blank\"");
		json.append(",\"title\":").append(texto(titulo));
		json.append(",\"status\":").append(status.value());
		if (detalhe != null) {
			json.append(",\"detail\":").append(texto(detalhe));
		}
		json.append(",\"instance\":").append(texto(request.getRequestURI())).append('}');
		response.getWriter().write(json.toString());
	}

	private static String texto(String valor) {
		StringBuilder s = new StringBuilder("\"");
		for (char c : valor.toCharArray()) {
			switch (c) {
				case '"' -> s.append("\\\"");
				case '\\' -> s.append("\\\\");
				default -> {
					if (c < 0x20) {
						s.append(String.format("\\u%04x", (int) c));
					}
					else {
						s.append(c);
					}
				}
			}
		}
		return s.append('"').toString();
	}

}
