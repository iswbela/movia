package br.com.movia.documentos;

import java.util.Map;
import java.util.Set;
import java.util.UUID;

import br.com.movia.empresas.Permissao;

/**
 * Quem tem documentos (frota, motoristas) e se apresenta ao módulo {@code documentos}, que não
 * conhece os donos: os alertas do Início (019a, ADR-027) e, depois, a tela de Alertas (016a) contam
 * só os documentos dos donos ativos e mostram o nome de cada um.
 */
public interface DonosComDocumentos {

	DonoTipo donoTipo();

	/**
	 * Donos ativos na empresa do contexto e como aparecem nos textos ("ônibus 1011", "Rogério
	 * Campos"). Desativados ficam de fora.
	 */
	Map<UUID, String> ativos();

	/**
	 * Permissões que quem vê os documentos desses donos precisa ter (050a): vazio, toda a gestão; os motoristas
	 * pedem {@code acessar_operadores} (antes, a manutenção não os via).
	 */
	Set<Permissao> exige();

}
