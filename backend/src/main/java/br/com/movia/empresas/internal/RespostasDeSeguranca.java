package br.com.movia.empresas.internal;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.AuthorityAuthorizationDecision;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.security.authorization.AuthorizationResult;
import org.springframework.security.authorization.ExpressionAuthorizationDecision;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;
import br.com.movia.empresas.UsuarioLogado;

/** 401 e 403 da camada de segurança em {@code ProblemDetail}, com mensagens em pt-BR. */
@Component
class RespostasDeSeguranca implements AuthenticationEntryPoint, AccessDeniedHandler {

	/** Título do 403 de uma rota de funcionalidade fora do plano do cliente (050e, RN-14). */
	static final String FORA_DO_PLANO = "Esta funcionalidade não faz parte do plano do seu cliente.";
	static final String MUDAR_DE_PLANO = "Fale com a equipe Movia para mudar de plano.";

	/** Os códigos citados numa regra de autorização: {@code hasAuthority('acessar_ponto')}. */
	private static final Pattern CODIGO = Pattern.compile("'([a-z_]+)'");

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
		if (comPapel(SegurancaConfig.PAPEL_SENHA_PROVISORIA)) {
			// RN-4 da 009: a sessão aberta com a senha provisória só cria a senha e sai.
			escrever(response, HttpStatus.FORBIDDEN, "Crie sua senha para continuar.", null, request, "criarSenha");
			return;
		}
		if (comPapel(SegurancaConfig.PAPEL_CODIGO_PENDENTE)) {
			// SCRUM-7: a sessão que espera o código do aplicativo só informa o código e sai.
			escrever(response, HttpStatus.FORBIDDEN, "Informe o código do aplicativo para continuar.", null, request,
					"informarCodigo");
			return;
		}
		if (foraDoPlano(e)) {
			escrever(response, HttpStatus.FORBIDDEN, FORA_DO_PLANO, MUDAR_DE_PLANO, request);
			return;
		}
		escrever(response, HttpStatus.FORBIDDEN, "Seu perfil não tem acesso a esta área.", null, request);
	}

	/**
	 * A rota recusada pede permissões de funcionalidades que o plano do cliente não libera (050e, RN-14): todas as
	 * permissões citadas na regra (o {@code @PreAuthorize} ou a regra da URL) são de funcionalidades fora do plano.
	 */
	static boolean foraDoPlano(AccessDeniedException e) {
		if (!(e instanceof AuthorizationDeniedException negada)) {
			return false;
		}
		Acesso acesso = UsuarioLogado.acessoAtual();
		if (!acesso.gestao()) {
			return false;
		}
		List<Permissao> pedidas = permissoesDa(negada.getAuthorizationResult());
		return !pedidas.isEmpty() && pedidas.stream().noneMatch(p -> acesso.noPlano(p.funcionalidade()));
	}

	private static List<Permissao> permissoesDa(AuthorizationResult resultado) {
		List<String> codigos = new ArrayList<>();
		if (resultado instanceof ExpressionAuthorizationDecision expressao) {
			Matcher m = CODIGO.matcher(expressao.getExpression().getExpressionString());
			while (m.find()) {
				codigos.add(m.group(1));
			}
		}
		else if (resultado instanceof AuthorityAuthorizationDecision autoridades) {
			autoridades.getAuthorities().forEach(a -> codigos.add(a.getAuthority()));
		}
		List<Permissao> permissoes = new ArrayList<>();
		for (String codigo : codigos) {
			Permissao.doCodigo(codigo).ifPresent(permissoes::add);
		}
		return permissoes;
	}

	private static boolean comPapel(String papel) {
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		return auth != null && auth.getAuthorities().stream().anyMatch(a -> papel.equals(a.getAuthority()));
	}

	static void escrever(HttpServletResponse response, HttpStatus status, String titulo, String detalhe,
			HttpServletRequest request) throws IOException {
		escrever(response, status, titulo, detalhe, request, null);
	}

	/**
	 * @param marca campo marcado {@code true}, para a tela levar ao passo que falta: {@code criarSenha} ("Crie sua
	 * senha"), {@code informarCodigo} (código do aplicativo, SCRUM-7) ou {@code outraAba} (aviso da troca de cliente
	 * em outra aba, 050f); nulo sem marca
	 */
	static void escrever(HttpServletResponse response, HttpStatus status, String titulo, String detalhe,
			HttpServletRequest request, String marca) throws IOException {
		response.setStatus(status.value());
		response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
		response.setCharacterEncoding("UTF-8");
		StringBuilder json = new StringBuilder("{\"type\":\"about:blank\"");
		json.append(",\"title\":").append(texto(titulo));
		json.append(",\"status\":").append(status.value());
		if (detalhe != null) {
			json.append(",\"detail\":").append(texto(detalhe));
		}
		json.append(",\"instance\":").append(texto(request.getRequestURI()));
		if (marca != null) {
			json.append(",\"").append(marca).append("\":true");
		}
		json.append('}');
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
