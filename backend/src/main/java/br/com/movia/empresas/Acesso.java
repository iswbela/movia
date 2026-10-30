package br.com.movia.empresas;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

/**
 * O que uma pessoa pode fazer numa empresa (demanda 050a, ADR-047): os perfis dela ali, as permissões efetivas (a
 * união das permissões dos perfis, RN-5), se tem o perfil Administrador (todas as permissões do catálogo, calculadas,
 * RN-6) e se é admin Movia (o mesmo do Administrador, mais a Plataforma, RN-7).
 *
 * @param perfis os perfis do vínculo, na ordem da lista de perfis; vazio para o admin Movia
 * @param permissoes os códigos das permissões efetivas
 * @param administrador tem o perfil Administrador, ou é admin Movia
 * @param adminMovia tem a marca de admin do sistema (046)
 * @param gestao entra na gestão (Motorista e Cliente, da fase 2, não entram)
 * @param funcionalidades os códigos das funcionalidades do plano do cliente (050e): as permissões já vêm cortadas por
 * elas (plano ∩ perfis, RN-13)
 */
public record Acesso(List<PerfilDoAcesso> perfis, Set<String> permissoes, boolean administrador, boolean adminMovia,
		boolean gestao, Set<String> funcionalidades) implements Serializable {

	/** Rótulo do topo para o admin Movia (007, RN-9; o termo da 050c, RN-2). */
	public static final String ROTULO_ADMIN_MOVIA = "Admin Movia";

	/** Sem vínculo ativo: nada liberado. */
	public static final Acesso NENHUM = new Acesso(List.of(), Set.of(), false, false, false, Set.of());

	public Acesso {
		perfis = List.copyOf(perfis);
		permissoes = Set.copyOf(permissoes);
		// Uma sessão gravada antes da 050e não tem as funcionalidades: o filtro de cada requisição as lê de novo.
		funcionalidades = funcionalidades == null ? Set.of() : Set.copyOf(funcionalidades);
	}

	/** Com todas as funcionalidades do catálogo (fora de um plano: os cálculos da empresa e os testes). */
	public Acesso(List<PerfilDoAcesso> perfis, Set<String> permissoes, boolean administrador, boolean adminMovia,
			boolean gestao) {
		this(perfis, permissoes, administrador, adminMovia, gestao, todasAsFuncionalidades());
	}

	/** Um perfil da pessoa: o código e o nome que aparece na tela. */
	public record PerfilDoAcesso(String codigo, String nome) implements Serializable {
	}

	/** Um perfil como está gravado na empresa, com as permissões que ele guarda. */
	public record PerfilGravado(String codigo, String nome, boolean administrador, boolean acessaGestao,
			Set<String> permissoes) {
	}

	/**
	 * Junta os perfis de uma pessoa (RN-5 e RN-6): o Administrador tem todo o catálogo, sem lista própria, e uma
	 * permissão nova do catálogo chega a ele sozinha; os outros somam as permissões que guardam. Códigos fora do
	 * catálogo não valem nada.
	 */
	public static Acesso dosPerfis(Collection<PerfilGravado> perfis, Collection<String> catalogo) {
		return dosPerfis(perfis, catalogo, todasAsFuncionalidades());
	}

	/**
	 * Plano ∩ perfis (050e, RN-13): como {@link #dosPerfis(Collection, Collection)}, com o catálogo cortado pelas
	 * funcionalidades do plano. O Administrador tem tudo o que o plano libera; os perfis guardam as permissões de
	 * fora do plano, que voltam a valer se a funcionalidade voltar.
	 */
	public static Acesso dosPerfis(Collection<PerfilGravado> perfis, Collection<String> catalogo,
			Set<String> funcionalidades) {
		List<String> doPlano = doPlano(catalogo, funcionalidades);
		boolean administrador = perfis.stream().anyMatch(PerfilGravado::administrador);
		Set<String> permissoes = new LinkedHashSet<>();
		if (administrador) {
			permissoes.addAll(doPlano);
		}
		else {
			perfis.forEach(p -> p.permissoes().stream().filter(doPlano::contains).forEach(permissoes::add));
		}
		List<PerfilDoAcesso> lista = new ArrayList<>();
		perfis.forEach(p -> lista.add(new PerfilDoAcesso(p.codigo(), p.nome())));
		boolean gestao = perfis.stream().anyMatch(PerfilGravado::acessaGestao);
		return new Acesso(lista, permissoes, administrador, false, gestao, funcionalidades);
	}

	/** Admin Movia (RN-7): as permissões do Administrador em qualquer cliente ativo, sem precisar de vínculo. */
	public static Acesso adminMovia(Collection<String> catalogo) {
		return adminMovia(catalogo, todasAsFuncionalidades());
	}

	/** Admin Movia num cliente: o mesmo do Administrador, também limitado ao plano do cliente (050e, RN-13). */
	public static Acesso adminMovia(Collection<String> catalogo, Set<String> funcionalidades) {
		return new Acesso(List.of(), new LinkedHashSet<>(doPlano(catalogo, funcionalidades)), true, true, true,
				funcionalidades);
	}

	/**
	 * As permissões do catálogo cujas funcionalidades estão no plano (050e, RN-13). Um código fora do catálogo de
	 * {@link Permissao} (o teste do CA-7 da 050a) não tem funcionalidade conhecida e fica.
	 */
	static List<String> doPlano(Collection<String> catalogo, Set<String> funcionalidades) {
		return catalogo.stream()
			.filter(c -> Permissao.doCodigo(c)
				.map(p -> funcionalidades.contains(p.funcionalidade().codigo()))
				.orElse(true))
			.toList();
	}

	/** Os códigos de todas as funcionalidades do catálogo. */
	public static Set<String> todasAsFuncionalidades() {
		Set<String> todas = new LinkedHashSet<>();
		for (Funcionalidade f : Funcionalidade.values()) {
			todas.add(f.codigo());
		}
		return todas;
	}

	/** Se a funcionalidade faz parte do plano do cliente (050e). */
	public boolean noPlano(Funcionalidade funcionalidade) {
		return funcionalidades.contains(funcionalidade.codigo());
	}

	/**
	 * Vê tudo da empresa: para os cálculos que são da empresa e não de uma pessoa (ex.: a conferência de prazos,
	 * 017b), que antes usavam o perfil do diretor.
	 */
	public static Acesso completo() {
		return new Acesso(List.of(), new LinkedHashSet<>(Permissao.catalogo()), true, false, true);
	}

	public boolean pode(Permissao permissao) {
		return permissoes.contains(permissao.codigo());
	}

	public boolean temPerfil(String codigo) {
		return perfis.stream().anyMatch(p -> p.codigo().equals(codigo));
	}

	/** Os perfis separados por " · " (RN-11); "Admin Movia" para o admin Movia (050c, RN-2). */
	public String rotulo() {
		if (adminMovia) {
			return ROTULO_ADMIN_MOVIA;
		}
		return perfis.stream().map(PerfilDoAcesso::nome).collect(Collectors.joining(" · "));
	}

	/**
	 * Identifica o que a pessoa vê: quem tem as mesmas permissões vê o mesmo Início e pode dividir a mesma
	 * fotografia do resumo diário (020; 050a, RN-10).
	 */
	public String chave() {
		return String.join(",", new TreeSet<>(permissoes));
	}

}
