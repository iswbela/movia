package br.com.movia.empresas.internal;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.web.filter.OncePerRequestFilter;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Liga a empresa da sessão ao contexto de isolamento durante toda a requisição. O id vem só da
 * sessão: parâmetros, corpo e cabeçalhos da requisição nunca escolhem a empresa (RN-10 da 002).
 */
class ContextoDaEmpresaFilter extends OncePerRequestFilter {

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		UsuarioLogado usuario = UsuarioLogado.atual().filter(UsuarioLogado::temEmpresa).orElse(null);
		if (usuario == null) {
			chain.doFilter(request, response);
			return;
		}
		try {
			EmpresaContexto.executarComo(usuario.empresa().id(), () -> {
				try {
					chain.doFilter(request, response);
				}
				catch (IOException | ServletException e) {
					throw new FalhaNaCadeia(e);
				}
			});
		}
		catch (FalhaNaCadeia falha) {
			if (falha.getCause() instanceof IOException io) {
				throw io;
			}
			throw (ServletException) falha.getCause();
		}
	}

	private static final class FalhaNaCadeia extends RuntimeException {

		FalhaNaCadeia(Exception causa) {
			super(causa);
		}

	}

}
