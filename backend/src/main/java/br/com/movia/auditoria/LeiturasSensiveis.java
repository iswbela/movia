package br.com.movia.auditoria;

import java.util.UUID;

/**
 * Registro de leitura de dado sensível, como "mostrar CPF" (HANDOFF §6, regra 12; demanda 013a).
 * Vale para qualquer entidade e campo: motoristas agora, RENAVAM, chassi e exame toxicológico
 * depois (demanda 011).
 *
 * <pre>
 * return transacao.execute(s -> {
 *     Motorista m = carregar(id);                        // 404 antes de registrar
 *     leituras.registrar("motorista", m.getId(), "cpf"); // grava antes de devolver o valor
 *     return m.getCpf();
 * });
 * </pre>
 *
 * <p>Falha fechada: o registro é gravado na transação de quem chama, que precisa estar aberta e
 * com empresa. Se a gravação falhar, a exceção desfaz a transação, e quem chama não devolve o valor.
 * O valor lido nunca vai para o histórico nem para o log.
 */
public interface LeiturasSensiveis {

	/**
	 * Grava no histórico da empresa quem leu o campo, quando, a entidade e o registro, sem o valor.
	 * @param campo nome do campo na entidade, ex.: {@code "cpf"}
	 * @throws IllegalStateException sem transação aberta ou sem empresa no contexto
	 */
	void registrar(String entidade, UUID registroId, String campo);

}
