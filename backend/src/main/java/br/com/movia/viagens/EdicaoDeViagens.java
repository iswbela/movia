package br.com.movia.viagens;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Criar a viagem extra ou regular avulsa, editar a marcada e corrigir a que já aconteceu (demanda 018d).
 * Criar insere com o próximo nº do dia e registra "criacao" no histórico; editar e corrigir gravam pelo
 * caminho das viagens ({@link GravacaoDeViagens#alterar}), com a trava, a versão e o histórico. Só
 * administrador, diretor e tráfego (RN-15). Veículo e motorista passam pela regra de
 * {@link DisponibilidadeParaViagens} (RN-3 e RN-4), menos na correção (RN-8).
 *
 * <p>Recusas saem como {@link RecusaNaViagem}: 403 (perfil), 404 (viagem de outra empresa ou
 * inexistente), 409 (situação sem edição, outra pessoa salvou antes, medição enviada sem a ciência) e 422
 * (campo inválido, com o campo). Nada é gravado quando recusa. Roda na empresa do contexto (RLS).
 */
public interface EdicaoDeViagens {

	/**
	 * Uma viagem nova (RN-1). Horários em "HH:mm"; a chegada prevista só vale para a linha sem duração.
	 * @param tipo {@code extra} ou {@code regular} (regular avulsa)
	 * @param sentido {@code ida} ou {@code volta}
	 * @param veiculoId e {@code motoristaId}: opcionais ("a definir")
	 */
	record NovaViagem(String tipo, UUID contratoId, UUID linhaId, LocalDate data, String saidaPrevista,
			String chegadaPrevista, UUID turnoId, String sentido, Integer passageirosPrevistos, UUID veiculoId,
			UUID motoristaId, String observacao) {
	}

	/** @param numero "053" */
	record Criada(UUID id, String numero, LocalDate data) {
	}

	/** Cria a viagem Programada com o próximo nº do dia (RN-2 e RN-5). */
	Criada criar(NovaViagem nova);

	/**
	 * O que o painel de edição da marcada manda (RN-6): tipo, cliente e contrato não mudam.
	 * @param versao a versão que o painel abriu (RN-14)
	 */
	record Edicao(Integer versao, UUID linhaId, UUID turnoId, String sentido, LocalDate data, String saidaPrevista,
			String chegadaPrevista, Integer passageirosPrevistos, UUID veiculoId, UUID motoristaId,
			String observacao) {
	}

	/**
	 * @param mudou falso quando nada mudou: nada foi gravado (RN-12)
	 * @param numero o nº depois da edição (muda com a data, RN-7)
	 */
	record Editada(boolean mudou, String numero, LocalDate data) {
	}

	Editada editar(UUID viagem, Edicao edicao);

	/**
	 * O que o painel de correção da concluída manda (RN-8). Horários reais em "HH:mm".
	 * @param cienteDaMedicao marcou "Estou ciente" no aviso de medição já enviada (RN-13)
	 */
	record Correcao(Integer versao, String saidaReal, String chegadaReal, Integer passageirosEmbarcados,
			UUID veiculoId, UUID motoristaId, Integer kmInicial, Integer kmFinal, String observacao, String motivo,
			boolean cienteDaMedicao) {
	}

	/** @param atrasoMin o atraso depois da correção (RN-9) */
	record Corrigida(boolean mudou, int atrasoMin) {
	}

	Corrigida corrigir(UUID viagem, Correcao correcao);

}
