package br.com.movia.empresas.internal;

import java.util.ArrayList;
import java.util.List;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.UsuarioLogado;

/**
 * As autoridades do Spring Security de uma sessão (demanda 050a): {@code ROLE_AUTENTICADO}; na empresa,
 * {@code ROLE_GESTAO} para quem entra na gestão, uma autoridade por permissão efetiva ({@code gerar_os}),
 * {@code ROLE_ADMINISTRADOR} para o perfil Administrador e o admin Movia, e {@code ROLE_ADMIN_DO_SISTEMA} só para o
 * admin Movia.
 */
final class Autoridades {

	static final String PAPEL_AUTENTICADO = "ROLE_AUTENTICADO";
	static final String PAPEL_GESTAO = "ROLE_GESTAO";
	static final String PAPEL_ADMINISTRADOR = "ROLE_ADMINISTRADOR";

	private Autoridades() {
	}

	static List<SimpleGrantedAuthority> de(UsuarioLogado usuario) {
		List<SimpleGrantedAuthority> papeis = new ArrayList<>();
		papeis.add(new SimpleGrantedAuthority(PAPEL_AUTENTICADO));
		if (!usuario.temEmpresa()) {
			return papeis;
		}
		Acesso acesso = usuario.acesso();
		if (acesso.gestao()) {
			papeis.add(new SimpleGrantedAuthority(PAPEL_GESTAO));
			acesso.permissoes().stream().sorted().map(SimpleGrantedAuthority::new).forEach(papeis::add);
			if (acesso.administrador()) {
				papeis.add(new SimpleGrantedAuthority(PAPEL_ADMINISTRADOR));
			}
		}
		// Clientes e admins do sistema (demanda 046): só com a marca, e dentro de uma empresa, como o resto da gestão.
		if (usuario.adminDoSistema()) {
			papeis.add(new SimpleGrantedAuthority(SegurancaConfig.PAPEL_ADMIN_DO_SISTEMA));
		}
		return papeis;
	}

	static Authentication autenticacao(UsuarioLogado usuario) {
		return UsernamePasswordAuthenticationToken.authenticated(usuario, null, de(usuario));
	}

}
