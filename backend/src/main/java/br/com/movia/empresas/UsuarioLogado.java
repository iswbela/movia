package br.com.movia.empresas;

import java.io.Serializable;
import java.security.Principal;
import java.util.Optional;
import java.util.UUID;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Quem está usando o sistema nesta sessão e em qual empresa. Antes de escolher a empresa, {@code empresa} é nula e
 * {@code acesso} é {@link Acesso#NENHUM}. O acesso (perfis e permissões) é lido do banco de novo a cada requisição
 * (demanda 050a), para que a mudança de um perfil valha logo, sem sair e entrar.
 *
 * @param adminDoSistema marca global de admin do sistema, o admin Movia (demanda 007, ADR-021): na empresa, tem as
 * permissões do perfil Administrador (050a, RN-7)
 */
public record UsuarioLogado(UUID usuarioId, String nome, EmpresaDaSessao empresa, boolean adminDoSistema,
		Acesso acesso) implements Principal, Serializable {

	public static final String ROTULO_ADMIN_DO_SISTEMA = Acesso.ROTULO_ADMIN_MOVIA;

	public record EmpresaDaSessao(UUID id, String codigo, String nome) implements Serializable {
	}

	public UsuarioLogado {
		if (acesso == null) {
			acesso = Acesso.NENHUM;
		}
	}

	/** Usuário sem a marca de admin do sistema. */
	public UsuarioLogado(UUID usuarioId, String nome, EmpresaDaSessao empresa, Acesso acesso) {
		this(usuarioId, nome, empresa, false, acesso);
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

	public UsuarioLogado naEmpresa(EmpresaDaSessao empresa, Acesso acesso) {
		return new UsuarioLogado(usuarioId, nome, empresa, adminDoSistema, acesso);
	}

	public UsuarioLogado comAcesso(Acesso acesso) {
		return new UsuarioLogado(usuarioId, nome, empresa, adminDoSistema, acesso);
	}

	public boolean pode(Permissao permissao) {
		return acesso.pode(permissao);
	}

	/** Tem o perfil Administrador na empresa, ou é admin Movia (RN-3, RN-6 e RN-7). */
	public boolean administrador() {
		return acesso.administrador();
	}

	/** "Admin Movia" para quem tem a marca (050c, RN-2); senão, os perfis separados por " · " (050a, RN-11). */
	public String rotuloDoPerfil() {
		return adminDoSistema ? ROTULO_ADMIN_DO_SISTEMA : acesso.rotulo();
	}

	public static Optional<UsuarioLogado> atual() {
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		return auth != null && auth.getPrincipal() instanceof UsuarioLogado u ? Optional.of(u) : Optional.empty();
	}

	/** O acesso de quem está na requisição; {@link Acesso#NENHUM} fora de uma sessão com empresa. */
	public static Acesso acessoAtual() {
		return atual().map(UsuarioLogado::acesso).orElse(Acesso.NENHUM);
	}

	/** Se quem está na requisição tem a permissão. */
	public static boolean atualPode(Permissao permissao) {
		return acessoAtual().pode(permissao);
	}

}
