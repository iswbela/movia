package br.com.movia.auditoria;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;

/**
 * Registro explícito no histórico, para eventos que não são a alteração de uma entidade
 * {@link Auditavel} (ex.: dar acesso a um usuário, demanda 008). Grava na empresa do contexto,
 * na transação de quem chama, com o autor da sessão (RN-5 e RN-7 da demanda 003).
 */
public interface RegistroDeHistorico {

	/**
	 * @param detalhe dados do evento, sem nenhum valor sensível (nunca senha)
	 */
	default void registrar(String entidade, UUID registroId, Operacao operacao, List<Alteracao> alteracoes,
			Map<String, String> detalhe) {
		registrar(entidade, registroId, operacao, alteracoes, detalhe, null);
	}

	/**
	 * Como {@link #registrar(String, UUID, Operacao, List, Map)}, com o motivo no campo próprio da
	 * entrada (RN-3 da demanda 003), ex.: cancelar ou reabrir uma OS (demanda 024b).
	 * @param motivo nulo quando a ação não tem motivo
	 */
	void registrar(String entidade, UUID registroId, Operacao operacao, List<Alteracao> alteracoes,
			Map<String, String> detalhe, String motivo);

}
