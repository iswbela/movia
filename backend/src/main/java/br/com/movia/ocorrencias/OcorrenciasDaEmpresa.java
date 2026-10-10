package br.com.movia.ocorrencias;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Ocorrências da empresa do contexto (demanda 023, RN-5): as de uma viagem e as de um ônibus, da mais
 * recente para a mais antiga, para Viagens (painel), Relatórios (029) e a ficha do ônibus. Só leitura;
 * o isolamento vem do banco (RLS). Quem chama decide o que o perfil vê.
 */
public interface OcorrenciasDaEmpresa {

	List<Resumo> daViagem(UUID viagemId);

	List<Resumo> doOnibus(UUID veiculoId);

	/** As de {@code inicio} a {@code fim}, inclusive, pelo dia no horário de Brasília (Relatórios, 029). */
	List<Resumo> doPeriodo(LocalDate inicio, LocalDate fim);

	/**
	 * Uma linha da lista.
	 * @param numero "OC-0405": único por empresa
	 * @param data dia da ocorrência no horário de Brasília
	 * @param hora "HH:mm" no horário de Brasília
	 * @param tipo {@code atraso}, {@code quebra}, {@code acidente}, {@code passageiro}, {@code avaria} ou
	 *        {@code objeto_esquecido}
	 * @param gravidade {@code baixa}, {@code media} ou {@code alta}
	 * @param status {@code aberta}, {@code em_tratamento} ou {@code resolvida}
	 * @param linha código da linha da viagem; nulo sem viagem (RN-3)
	 * @param viagemId nulo sem viagem ou para quem não abre Viagens (manutenção, RN-4)
	 * @param viagem nº da viagem ("007"); nulo sem viagem
	 * @param responsavel texto livre nesta fase ("Júlio Ramos (tráfego)", RN-3)
	 */
	record Resumo(UUID id, String numero, LocalDate data, String hora, String tipo, String gravidade, String status,
			UUID veiculoId, String veiculo, String linha, UUID viagemId, String viagem, String responsavel) {
	}

}
