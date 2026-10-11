package br.com.movia.pendencias.internal;

import java.util.Arrays;
import java.util.Optional;

/**
 * O papel de quem cuida (016b, RN-6): Oficina, Tráfego, Escritório e Diretor na escolha "Outra pessoa";
 * o administrador só pelo "Eu" (o papel do perfil de quem está na sessão). O código é o do perfil.
 */
enum Papel {

	MANUTENCAO("manutencao", "Oficina", "a", "manutenção"),
	TRAFEGO("trafego", "Tráfego", "o", "tráfego"),
	ADMINISTRATIVO("administrativo", "Escritório", "o", "administrativo"),
	DIRETOR("diretor", "Diretor", "o", "diretor"),
	ADMINISTRADOR("administrador", "Admin da empresa", "o", "administrador");

	final String codigo;
	final String rotulo;
	/** Artigo para "com a Oficina", "com o Tráfego" (RN-8). */
	final String artigo;
	/** O perfil entre parênteses, como nas Ocorrências (023): "Júlio Ramos (tráfego)". */
	final String doPerfil;

	Papel(String codigo, String rotulo, String artigo, String doPerfil) {
		this.codigo = codigo;
		this.rotulo = rotulo;
		this.artigo = artigo;
		this.doPerfil = doPerfil;
	}

	static Optional<Papel> doCodigo(String codigo) {
		return Arrays.stream(values()).filter(p -> p.codigo.equals(codigo)).findFirst();
	}

	/** "Oficina" ou "Tráfego · Júlio Ramos" (RN-9). */
	static String rotulo(String papel, String pessoa) {
		String nome = doCodigo(papel).map(p -> p.rotulo).orElse(papel);
		return pessoa == null ? nome : nome + " · " + pessoa;
	}

	/**
	 * No formato das Ocorrências (023) e de Alertas (016c, RN-13 e RN-16): "Júlio Ramos (tráfego)" ou, sem
	 * pessoa, só o papel ("Oficina").
	 */
	static String comPerfil(String papel, String pessoa) {
		Optional<Papel> p = doCodigo(papel);
		if (pessoa == null) {
			return p.map(x -> x.rotulo).orElse(papel);
		}
		return pessoa + " (" + p.map(x -> x.doPerfil).orElse(papel) + ")";
	}

}
