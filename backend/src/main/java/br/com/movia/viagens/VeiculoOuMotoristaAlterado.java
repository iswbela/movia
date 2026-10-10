package br.com.movia.viagens;

import java.time.LocalDate;
import java.util.UUID;

import br.com.movia.viagens.GravacaoDeViagens.Referencia;

/**
 * O veículo ou o motorista de uma viagem de hoje mudou fora da escala, na edição da marcada (demanda
 * 018d, com a regra da 015c: toda troca de hoje entra em "Enviar alterações"). Publicado dentro da
 * transação da edição: quem guarda as alterações da escala (o módulo {@code escala}) as registra na
 * mesma transação, e uma falha desfaz a edição inteira. Assim {@code viagens} não depende da escala.
 * @param acao junta as trocas da mesma edição (veículo e motorista)
 * @param tipo {@code veiculo} ou {@code motorista}
 * @param antes o que estava na viagem, ou nulo
 * @param depois o que entrou (nunca nulo: tirar o motorista, "a definir", não é uma troca a enviar)
 */
public record VeiculoOuMotoristaAlterado(UUID acao, UUID viagem, LocalDate dia, String tipo, Referencia antes,
		Referencia depois) {
}
