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
	void registrar(String entidade, UUID registroId, Operacao operacao, List<Alteracao> alteracoes,
			Map<String, String> detalhe);

}
