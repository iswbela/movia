package br.com.movia.empresas.internal;

import java.io.IOException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.AcessosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Lê do banco, a cada requisição, os perfis e as permissões de quem está na sessão (demanda 050a; 050b, RN-7), antes
 * da autorização. A sessão do servidor guarda só quem é e a empresa; as permissões não ficam presas ao retrato do
 * login. O contexto novo vale só para esta requisição: não é gravado na sessão.
 */
class AcessoDaRequisicaoFilter extends OncePerRequestFilter {

	private final AcessosDaEmpresa acessos;

	AcessoDaRequisicaoFilter(AcessosDaEmpresa acessos) {
		this.acessos = acessos;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		UsuarioLogado usuario = UsuarioLogado.atual().filter(UsuarioLogado::temEmpresa).orElse(null);
		if (usuario != null) {
			Acesso acesso = EmpresaContexto.executarComo(usuario.empresa().id(),
					() -> acessos.daPessoa(usuario.usuarioId(), usuario.adminDoSistema()));
			SecurityContext contexto = SecurityContextHolder.createEmptyContext();
			contexto.setAuthentication(Autoridades.autenticacao(usuario.comAcesso(acesso)));
			SecurityContextHolder.setContext(contexto);
		}
		chain.doFilter(request, response);
	}

}
