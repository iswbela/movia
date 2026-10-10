package br.com.movia.passageiros;

import java.util.List;
import java.util.UUID;

/**
 * Passageiros da empresa do contexto (demanda 022, RN-4): os de uma linha e a contagem por linha e
 * turno de um contrato, para Viagens (018a), ocupação e medições. Só leitura e só os ativos (RN-5);
 * o isolamento vem do banco (RLS).
 */
public interface PassageirosDaEmpresa {

	/** Os passageiros da linha, por turno e nome; vazio se a linha não existe ou é de outra empresa. */
	List<Passageiro> daLinha(UUID linha);

	/** Uma entrada por linha do contrato, por código, com o total de cada turno do contrato. */
	List<ContagemDaLinha> contagemDoContrato(UUID contrato);

	record Passageiro(UUID id, String nome, String matricula, String turno, int pontoOrdem, String ponto) {
	}

	record ContagemDoTurno(String turno, int total) {
	}

	record ContagemDaLinha(UUID linhaId, String codigo, String nome, List<ContagemDoTurno> turnos, int total) {
	}

}
