package br.com.movia.empresas;

import java.io.Serializable;
import java.security.Principal;
import java.util.Optional;
import java.util.UUID;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Quem está usando o sistema nesta sessão e em qual empresa. Antes de escolher a empresa,
 * {@code empresa} e {@code perfil} são nulos. Fica guardado na sessão do servidor.
 */
public record UsuarioLogado(UUID usuarioId, String nome, EmpresaDaSessao empresa, Perfil perfil)
		implements Principal, Serializable {

	public record EmpresaDaSessao(UUID id, String codigo, String nome) implements Serializable {
	}

	/**
	 * Identifica a sessão na coluna principal_name, sem expor e-mail nem nome: o id do usuário e,
	 * depois de escolhida, o da empresa ({@code usuario:empresa}). Permite registrar no histórico da
	 * empresa a expiração de uma sessão.
	 */
	@Override
	public String getName() {
		return empresa == null ? usuarioId.toString() : usuarioId + ":" + empresa.id();
	}

	public boolean temEmpresa() {
		return empresa != null;
	}

	public UsuarioLogado naEmpresa(EmpresaDaSessao empresa, Perfil perfil) {
		return new UsuarioLogado(usuarioId, nome, empresa, perfil);
	}

	public static Optional<UsuarioLogado> atual() {
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		return auth != null && auth.getPrincipal() instanceof UsuarioLogado u ? Optional.of(u) : Optional.empty();
	}

}
