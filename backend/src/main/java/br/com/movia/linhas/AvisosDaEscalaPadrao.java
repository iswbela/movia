package br.com.movia.linhas;

import java.time.LocalDate;
import java.util.Map;
import java.util.UUID;

/**
 * O impedimento de hoje de cada ônibus e motorista ativo, para o aviso ao lado do nome na escolha da escala
 * padrão (014d, RN-9: "1009 — na oficina hoje"). Não bloqueia a escolha: o padrão vale por meses, e o
 * impedimento é tratado no dia pela Escala. Sem ciclo entre os módulos: o módulo {@code escala}, que já
 * depende de {@code linhas} e conhece documentos, oficina, "pode dirigir" e ausências, implementa esta
 * interface. Sem implementação, a lista sai sem avisos. Roda na empresa do contexto (RLS).
 */
public interface AvisosDaEscalaPadrao {

	/** Dos ônibus ativos, os impedidos no dia, com o motivo ("na oficina"). */
	Map<UUID, String> veiculos(LocalDate dia);

	/** Dos motoristas ativos, os impedidos no dia, com o motivo ("de férias"). */
	Map<UUID, String> motoristas(LocalDate dia);

}
