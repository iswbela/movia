package br.com.movia.documentos;

import java.util.Map;
import java.util.UUID;

import br.com.movia.empresas.Acesso;

/**
 * Quem cuida de cada linha de Alertas (017b, RN-12): a pendência de prazo aberta de cada fonte, que o
 * módulo {@code pendencias} implementa. O {@code documentos} a recebe por injeção e não conhece as
 * pendências (como {@link FonteDeAlertas}). Os números da tela não mudam: o chip é só um rótulo na linha.
 */
public interface AcompanhamentoDosPrazos {

	/**
	 * O chip do estado da pendência.
	 * @param pendencia o id, para abrir o painel ({@code /pendencias/<id>})
	 * @param status {@code aberta} ou {@code em_andamento}
	 * @param rotulo "aberta · Escritório" ou "em andamento · Patrícia Moura"
	 */
	record Acompanhamento(UUID pendencia, String status, String rotulo) {
	}

	/**
	 * As pendências de prazo abertas da empresa do contexto que o acesso vê, pela fonte (o documento ou o
	 * item do plano). Quem não vê operadores não recebe as de motorista (016b, RN-15; 050a, RN-10).
	 */
	Map<UUID, Acompanhamento> abertos(Acesso acesso);

}
