package br.com.movia.empresas.internal;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.http.HttpStatus;
import org.springframework.web.filter.OncePerRequestFilter;

import br.com.movia.empresas.UsuarioLogado;

/**
 * Recusa a requisição de uma aba que ainda mostra o cliente anterior (050f, RN-7): a sessão vale para o navegador
 * inteiro, e a tela informa no cabeçalho {@value #CABECALHO} o cliente que está mostrando. Se não for o cliente da
 * sessão, a resposta é 409 e nada é gravado. O cabeçalho nunca escolhe o cliente (RN-10 da 002): só confere.
 */
class ClienteDaTelaFilter extends OncePerRequestFilter {

	static final String CABECALHO = "X-Movia-Cliente";

	static final String OUTRA_ABA = "Você trocou de cliente em outra aba.";

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String daTela = request.getHeader(CABECALHO);
		UsuarioLogado usuario = UsuarioLogado.atual().filter(UsuarioLogado::temEmpresa).orElse(null);
		if (daTela != null && usuario != null && !daSessao(request)
				&& !daTela.equalsIgnoreCase(usuario.empresa().id().toString())) {
			RespostasDeSeguranca.escrever(response, HttpStatus.CONFLICT, OUTRA_ABA, "Recarregue a página para continuar.",
					request, "outraAba");
			return;
		}
		chain.doFilter(request, response);
	}

	/** As chamadas da própria sessão (ler, trocar de cliente, sair) valem em qualquer aba. */
	private static boolean daSessao(HttpServletRequest request) {
		String caminho = request.getRequestURI().substring(request.getContextPath().length());
		return caminho.equals("/api/sessao") || caminho.startsWith("/api/sessao/");
	}

}
