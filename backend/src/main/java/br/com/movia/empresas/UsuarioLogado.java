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
 *
 * @param adminDoSistema marca global de admin do sistema (demanda 007, ADR-021). Na empresa, ele
 * entra com o perfil administrador; a marca só serve para o rótulo do topo e o histórico.
 */
public record UsuarioLogado(UUID usuarioId, String nome, EmpresaDaSessao empresa, Perfil perfil,
		boolean adminDoSistema) implements Principal, Serializable {

	public static final String ROTULO_ADMIN_DO_SISTEMA = "Admin do sistema";

	public record EmpresaDaSessao(UUID id, String codigo, String nome) implements Serializable {
	}

	/** Usuário sem a marca de admin do sistema. */
	public UsuarioLogado(UUID usuarioId, String nome, EmpresaDaSessao empresa, Perfil perfil) {
		this(usuarioId, nome, empresa, perfil, false);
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
		return new UsuarioLogado(usuarioId, nome, empresa, perfil, adminDoSistema);
	}

	/** "Admin do sistema" para quem tem a marca; senão, o rótulo do perfil (RN-9 da 007). */
	public String rotuloDoPerfil() {
		return adminDoSistema ? ROTULO_ADMIN_DO_SISTEMA : perfil.rotulo();
	}

	public static Optional<UsuarioLogado> atual() {
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		return auth != null && auth.getPrincipal() instanceof UsuarioLogado u ? Optional.of(u) : Optional.empty();
	}

}
