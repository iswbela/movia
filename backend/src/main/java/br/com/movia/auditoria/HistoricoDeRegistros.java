package br.com.movia.auditoria;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Consulta do histórico de um registro, do mais recente para o mais antigo (RN-11 da demanda 003).
 * Roda na empresa do contexto: precisa de transação com empresa, como qualquer leitura de negócio.
 */
public interface HistoricoDeRegistros {

	Pagina consultar(String entidade, UUID registroId, int pagina, int tamanho);

	/**
	 * Como {@link #consultar}, sem as leituras de dado sensível: só o que mudou no registro. As
	 * leituras continuam gravadas (ADR-020) e ficam para uma tela própria de acessos (demanda 013b).
	 */
	Pagina consultarAlteracoes(String entidade, UUID registroId, int pagina, int tamanho);

	record Alteracao(String campo, String antes, String depois, boolean sensivel) {
	}

	/**
	 * @param autorNome nome do usuário ou "Sistema"
	 * @param autorAdminDoSistema a entrada foi feita por um admin do sistema (demanda 007, RN-12)
	 * @param detalhe dados do evento: {@code tarefa} (job) e {@code perfil} (acessos)
	 */
	record Entrada(Instant ocorridoEm, String autorTipo, UUID autorId, String autorNome,
			boolean autorAdminDoSistema, String entidade,
			UUID registroId, Operacao operacao, List<Alteracao> alteracoes, Map<String, String> detalhe,
			String motivo) {

		/** Nome do job, quando o autor é o sistema. */
		public String tarefa() {
			return detalhe.get("tarefa");
		}

	}

	/** @param pagina começa em 0 */
	record Pagina(List<Entrada> itens, int pagina, int tamanho, long total) {

		public int totalDePaginas() {
			return (int) ((total + tamanho - 1) / tamanho);
		}

	}

}
