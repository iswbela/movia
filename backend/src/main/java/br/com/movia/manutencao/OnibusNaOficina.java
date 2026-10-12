package br.com.movia.manutencao;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Ônibus na oficina agora, na empresa do contexto (demanda 024, RN-3): ônibus ativo com OS que
 * impede rodar em status aberto (aberta, em diagnóstico, aguardando peça ou em execução) ou com
 * qualquer OS em execução. Calculado na leitura, nunca gravado. O isolamento vem do banco (RLS).
 */
public interface OnibusNaOficina {

	/** Os ônibus na oficina, pelo id do ônibus. */
	Map<UUID, Passagem> agora();

	/** A passagem do ônibus pela oficina, se ele está lá agora. */
	Optional<Passagem> doOnibus(UUID onibus);

	/**
	 * A OS que deixa o ônibus na oficina. Com mais de uma, a aberta mais recentemente.
	 * @param numero "OS-0241"
	 * @param status gravado: {@code aberta}, {@code em_diagnostico}, {@code aguardando_peca} ou
	 *        {@code em_execucao}
	 * @param previsao previsão de saída; nula se a OS não tem
	 * @param tipo {@code corretiva} ou {@code preventiva}: "oficina" ou "revisão" no Início (031, RN-8)
	 * @param abertura quando a OS foi aberta (a nota "desde" da lista de ônibus, 037a RN-3)
	 */
	record Passagem(UUID os, String numero, String status, Instant previsao, String tipo, Instant abertura) {
	}

}
