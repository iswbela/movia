package br.com.movia.viagens;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Quem está livre para uma viagem nova ou editada (demanda 018d, RN-3 e RN-4), sem ciclo entre os
 * módulos: o módulo {@code escala}, que já depende de {@code viagens} e conhece a regra de
 * indisponibilidade e de sobreposição (015a e 015b), implementa esta interface. Roda na empresa do
 * contexto; o RLS isola as empresas (veículo ou motorista de outra empresa não aparece). Sem
 * implementação, a criação e a edição com veículo ou motorista são recusadas (falha fechada).
 */
public interface DisponibilidadeParaViagens {

	/**
	 * O horário da viagem.
	 * @param viagem a viagem em edição, que não conta como ocupando ninguém; nula na nova
	 * @param saida e {@code chegada} em "HH:mm"; a chegada antes da saída é do dia seguinte
	 * @param passageiros previstos; nulo ou 0 sem conferir os lugares
	 * @param linha e {@code turno}: o veículo padrão da linha no turno vem primeiro, se estiver livre
	 */
	record Horario(UUID viagem, LocalDate data, String saida, String chegada, Integer passageiros, UUID linha,
			UUID turno) {
	}

	/**
	 * Em que grupo a opção fica: sugerido (livre, sem impedimento e, no veículo, com lugares); outro (livre,
	 * mas com menos lugares que os previstos: pode ser escolhido com aviso); indisponível (esmaecido, não
	 * pode ser escolhido).
	 */
	enum Grupo {
		SUGERIDO, OUTRO, INDISPONIVEL
	}

	/**
	 * Um veículo ou motorista.
	 * @param rotulo o prefixo ("1016") ou o nome ("Paulo Barbosa")
	 * @param descricao "Van · 16 lugares"; nulo no motorista
	 * @param motivo o motivo na lista ("na oficina", "exame toxicológico vencido", "já está na volta das
	 *        18:05", "de férias", "desativado"); no outro, o aviso de lugares; nulo no sugerido
	 * @param recusa a frase da recusa ao salvar ("Paulo Barbosa já está na volta das 18:05 — escolha
	 *        outro."); nula quando pode ser escolhido
	 * @param ativo os desativados vêm só para a recusa: a lista não os mostra
	 */
	record Opcao(UUID id, String rotulo, Grupo grupo, String descricao, String motivo, String recusa,
			boolean ativo) {
	}

	/** Os veículos da empresa: sugeridos (o padrão da linha primeiro), outros e indisponíveis. */
	List<Opcao> veiculos(Horario horario);

	/** Os motoristas da empresa: sugeridos e indisponíveis, pelo nome. */
	List<Opcao> motoristas(Horario horario);

}
