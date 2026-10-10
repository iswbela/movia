package br.com.movia.manutencao;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Abrir uma OS na empresa do contexto (demanda 024c, RN-2 a RN-5), na transação de quem chama ou numa
 * própria. É o mesmo caminho do painel "Nova OS": as mesmas validações, o número sequencial da
 * empresa, a trava do item do plano já numa OS aberta e a entrada "Abriu a OS" no histórico, com o
 * autor da sessão. Feita para outros módulos abrirem OS (ex.: a 016c, a partir de um problema
 * avisado).
 *
 * <p>Recusas viram {@code ProblemDetail} pt-BR: 422 com o erro de cada campo (chaves iguais às dos
 * componentes de {@link NovaOs}) e 409 "Este item do plano já está na OS-0240.". O isolamento vem do
 * banco (RLS): ônibus e itens de outra empresa não existem para quem abre.
 */
public interface AberturaDeOs {

	OsAberta abrir(NovaOs os);

	/**
	 * @param tipo {@code preventiva} ou {@code corretiva}
	 * @param itensDoPlano itens do plano do mesmo ônibus (só em preventiva); vazio ou nulo sem itens
	 * @param origem {@code plano}, {@code checklist}, {@code trafego}, {@code ocorrencia} ou {@code outra}
	 * @param ocorrencia número da ocorrência ("OC-0405"), quando a origem é {@code ocorrencia}
	 * @param origemOutra o texto da origem, quando ela é {@code outra}
	 * @param oficina {@code propria} ou {@code terceirizada}
	 * @param oficinaNome obrigatório na terceirizada
	 * @param previsao previsão de saída, não antes de agora; nula sem previsão
	 */
	record NovaOs(UUID onibus, String tipo, List<UUID> itensDoPlano, String descricao, String origem,
			String ocorrencia, String origemOutra, Boolean impedeRodar, String oficina, String oficinaNome,
			String responsavel, Instant previsao) {
	}

	/** @param numero "OS-0242" */
	record OsAberta(UUID id, String numero, UUID onibus, String prefixo) {
	}

}
