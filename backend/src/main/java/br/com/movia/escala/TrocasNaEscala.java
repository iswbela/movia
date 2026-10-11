package br.com.movia.escala;

import java.util.List;
import java.util.UUID;

/**
 * Trocar o veículo ou o motorista de viagens de hoje e saber quem pode substituir (demanda 015b), para a
 * Escala e para quem resolve um problema fora dela (016c, "Solução sugerida"). Uma regra só: a lista de
 * candidatos e a troca valem o mesmo daqui e da tela da Escala.
 *
 * <p>Roda na empresa do contexto; o RLS isola as empresas (viagem, veículo ou motorista de outra empresa =
 * não encontrado, 404). Recusas saem como {@link br.com.movia.viagens.RecusaNaViagem}, com o status HTTP e
 * a mensagem em pt-BR: 403 (perfil), 404, 409 (a viagem não pode mais ser trocada ou a escala mudou) e 422
 * (o escolhido não pode: indisponível, ausente ou ocupado). Nada é gravado quando recusa.
 */
public interface TrocasNaEscala {

	/** O motivo no histórico da viagem quando a troca aplica a sugestão de um conflito (RN-10). */
	String MOTIVO_VEICULO_INDISPONIVEL = "Escala: veículo indisponível";
	String MOTIVO_MOTORISTA_NAO_PODE_DIRIGIR = "Escala: motorista não pode dirigir";
	String MOTIVO_SOBREPOSICAO = "Escala: sobreposição de horário";
	/** O motorista ausente escalado (034, RN-11). */
	String MOTIVO_MOTORISTA_AUSENTE = "Escala: motorista ausente";

	enum Campo {
		VEICULO, MOTORISTA
	}

	/**
	 * Em que grupo o candidato fica (RN-5): apto; não atende ao contrato (RN-4, pode ser escolhido com
	 * aviso); não pode (RN-2 e RN-3, não pode ser escolhido).
	 */
	enum Grupo {
		APTO, NAO_ATENDE, NAO_PODE
	}

	/**
	 * Quem pode substituir.
	 * @param rotulo o prefixo ("1007") ou o nome ("Adriano Gomes")
	 * @param tipo do veículo ({@code onibus}, {@code micro}, {@code van}); nulo no motorista
	 * @param descricao "46 lugares · 2023 · livre o dia todo", "pode dirigir · livre das 14:50 às 17:40"
	 * @param motivo por que não atende ou não pode ("sem ar-condicionado (exigido pelo contrato)", "Na
	 *        oficina", "Ocupado: viagem 037 (18:05–18:30)"); nulo no apto
	 * @param sugerido o primeiro apto (selo "Sugerido")
	 * @param reserva sem nenhuma viagem programada ou em andamento hoje (veículo de reserva, folguista)
	 */
	record Candidato(UUID id, String rotulo, String tipo, Grupo grupo, String descricao, String motivo,
			boolean sugerido, boolean reserva) {
	}

	/**
	 * Os veículos (ou motoristas) ativos que podem entrar nas viagens, menos os que já estão nelas, em ordem:
	 * os aptos, os que não atendem ao contrato e os que não podem (RN-5). Com várias viagens, o candidato
	 * precisa servir para todas (RN-3).
	 */
	List<Candidato> candidatos(Campo campo, List<UUID> viagens);

	/**
	 * Uma viagem do pedido, com o que a tela mostrava (RN-11): se a viagem já tiver outro veículo (ou
	 * motorista), a troca é recusada com 409.
	 */
	record ViagemDaTroca(UUID id, UUID veiculoAtual, UUID motoristaAtual) {
	}

	/**
	 * Põe o veículo e/ou o motorista nas viagens.
	 * @param veiculo nulo para não trocar o veículo
	 * @param motorista nulo para não trocar o motorista
	 * @param motivo vai para o histórico de cada viagem; opcional (RN-10)
	 */
	record Troca(List<ViagemDaTroca> viagens, UUID veiculo, UUID motorista, String motivo) {
	}

	/**
	 * Troca nas viagens, tudo ou nada (RN-7): cada viagem grava pelo caminho das viagens, com o histórico, e
	 * a troca fica registrada como alteração de hoje ainda não enviada aos motoristas, numa ação só (RN-9).
	 * Roda na transação de quem chama ou abre uma.
	 * @return o id da ação, que junta as viagens trocadas
	 */
	UUID trocar(Troca troca);

}
