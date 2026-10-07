package br.com.movia.empresas;

import java.util.Arrays;

/**
 * Perfil de um usuário numa empresa. O perfil vale por vínculo: o mesmo usuário pode ter perfis
 * diferentes em empresas diferentes.
 */
public enum Perfil {

	/** Equipe Movia: acesso total a cada empresa (P-6 da demanda 002, a revisar). */
	ADMINISTRADOR("administrador", "Administrador", true),
	DIRETOR("diretor", "Diretor", true),
	ADMINISTRATIVO("administrativo", "Administrativo", true),
	TRAFEGO("trafego", "Tráfego", true),
	MANUTENCAO("manutencao", "Manutenção", true),
	/** App do motorista (fase 2): autentica, mas não entra na gestão. */
	MOTORISTA("motorista", "Motorista", false),
	/** Portal do cliente (fase 2): autentica, mas não entra na gestão. */
	CLIENTE("cliente", "Cliente", false);

	private final String codigo;
	private final String rotulo;
	private final boolean acessaGestao;

	Perfil(String codigo, String rotulo, boolean acessaGestao) {
		this.codigo = codigo;
		this.rotulo = rotulo;
		this.acessaGestao = acessaGestao;
	}

	public String codigo() {
		return codigo;
	}

	public String rotulo() {
		return rotulo;
	}

	public boolean acessaGestao() {
		return acessaGestao;
	}

	/** Papel do Spring Security, ex.: {@code ROLE_DIRETOR}. */
	public String papel() {
		return "ROLE_" + name();
	}

	public static Perfil doCodigo(String codigo) {
		return Arrays.stream(values())
			.filter(p -> p.codigo.equals(codigo))
			.findFirst()
			.orElseThrow(() -> new IllegalArgumentException("Perfil desconhecido: " + codigo));
	}

	/** Papéis que entram na área de gestão. */
	public static String[] papeisDaGestao() {
		return Arrays.stream(values()).filter(Perfil::acessaGestao).map(Enum::name).toArray(String[]::new);
	}

}
