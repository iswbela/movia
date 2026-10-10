package br.com.movia.pendencias;

import java.util.UUID;

/**
 * Os avisos de problema para quem resolve fora do painel (demanda 016c, "Solução sugerida" e "Resolver
 * agora"): ler o aviso, gravar um novo, trocar quem cuida e registrar a solução aplicada. Cada operação
 * roda na transação de quem chama (ou abre uma), na empresa do contexto; o RLS isola as empresas. É o
 * mesmo caminho do painel: as mesmas validações, a mesma versão (edição simultânea) e o histórico pelo
 * {@link br.com.movia.auditoria.RegistroDeHistorico}, na mesma transação.
 *
 * <p>Recusas saem em {@code ProblemDetail} pt-BR: 404 (aviso de outra empresa ou, para a manutenção, de
 * motorista), 409 (aviso já resolvido ou cancelado, ou alterado por outra pessoa) e 422 com o erro de cada
 * campo.
 */
public interface AvisosDeProblema {

	/**
	 * Um aviso novo, como o modal "Avisar um problema" envia (016b, RN-3 a RN-6).
	 * @param eu "Eu": a pessoa da sessão, com o papel do perfil dela
	 * @param prazo dia e hora em São Paulo ({@code 2026-10-06T12:15}); nulo ou vazio sem prazo
	 */
	record NovoAviso(String categoria, UUID veiculoId, UUID motoristaId, Boolean impedeRodar, String observacao,
			String papel, UUID pessoaId, Boolean eu, String prazo) {
	}

	/** Quem cuida e o prazo, com a versão que a tela mostrava (016b, RN-9 e RN-10). */
	record QuemCuida(Integer versao, String papel, UUID pessoaId, Boolean eu, String prazo) {
	}

	/**
	 * A OS ligada ao aviso.
	 * @param numero "OS-0241"
	 * @param status o código gravado ({@code em_diagnostico}, …)
	 */
	record Conserto(UUID id, String numero, String status) {

		/** Concluída ou cancelada não prende mais o ônibus. */
		public boolean emAndamento() {
			return !"concluida".equals(status) && !"cancelada".equals(status);
		}

	}

	/**
	 * O aviso como a solução precisa.
	 * @param nomeDaCategoria "Quebrou / não liga"
	 * @param minusculo "quebrou / não liga", para o meio da frase
	 * @param alvo "ônibus 1009", "micro 1014" ou "Thiago Santos"
	 * @param prefixo do ônibus; nulo no motorista
	 * @param status {@code aberta}, {@code em_andamento}, {@code resolvida} ou {@code cancelada}
	 * @param conserto a OS ligada; nula sem nenhuma
	 */
	record Aviso(UUID id, String categoria, String nomeDaCategoria, String minusculo, UUID veiculoId,
			UUID motoristaId, String alvo, String prefixo, boolean impedeRodar, String observacao, String status,
			int versao, Conserto conserto) {

		public boolean aberto() {
			return "aberta".equals(status) || "em_andamento".equals(status);
		}

	}

	/** O aviso que a sessão vê; 404 se não existe na empresa ou se a manutenção não o vê. */
	Aviso aviso(UUID id);

	/** Grava o aviso (016b) e devolve o id. */
	UUID avisar(NovoAviso aviso);

	/**
	 * Troca quem cuida e o prazo (016b, RN-9 e RN-10), se mudou algo; 409 se a versão não é a gravada ou se o
	 * aviso já foi resolvido ou cancelado.
	 */
	void trocarQuemCuida(UUID id, QuemCuida quem);

	/**
	 * Registra no histórico do aviso o que o "Resolver agora" fez e, se abriu o conserto, liga a OS ao aviso
	 * (016c, RN-6, RN-11 e RN-18). O aviso continua aberto. 409 se já foi resolvido ou cancelado.
	 * @param os a OS aberta pelo "Resolver agora"; nula sem conserto
	 * @param texto "Solução aplicada: viagens 031, 034 e 051 passaram para o ônibus 1007 · motoristas avisados"
	 */
	void registrarSolucao(UUID id, UUID os, String texto);

}
