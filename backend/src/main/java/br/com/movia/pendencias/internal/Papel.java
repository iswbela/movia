package br.com.movia.pendencias.internal;

import java.util.Arrays;
import java.util.Optional;

/**
 * O papel de quem cuida (016b, RN-6): Oficina, Tráfego, Escritório e Diretor na escolha "Outra pessoa";
 * o administrador só pelo "Eu" (o papel do perfil de quem está na sessão). O código é o do perfil.
 */
enum Papel {

	MANUTENCAO("manutencao", "Oficina", "a"),
	TRAFEGO("trafego", "Tráfego", "o"),
	ADMINISTRATIVO("administrativo", "Escritório", "o"),
	DIRETOR("diretor", "Diretor", "o"),
	ADMINISTRADOR("administrador", "Admin da empresa", "o");

	final String codigo;
	final String rotulo;
	/** Artigo para "com a Oficina", "com o Tráfego" (RN-8). */
	final String artigo;

	Papel(String codigo, String rotulo, String artigo) {
		this.codigo = codigo;
		this.rotulo = rotulo;
		this.artigo = artigo;
	}

	static Optional<Papel> doCodigo(String codigo) {
		return Arrays.stream(values()).filter(p -> p.codigo.equals(codigo)).findFirst();
	}

	/** "Oficina" ou "Tráfego · Júlio Ramos" (RN-9). */
	static String rotulo(String papel, String pessoa) {
		String nome = doCodigo(papel).map(p -> p.rotulo).orElse(papel);
		return pessoa == null ? nome : nome + " · " + pessoa;
	}

}
