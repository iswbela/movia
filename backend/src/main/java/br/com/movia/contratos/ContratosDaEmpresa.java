package br.com.movia.contratos;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Contratos da empresa do contexto (demanda 014a, RN-5): a lista resumida e um contrato com os
 * turnos, para Linhas (014b), Viagens (018a), Medições (026) e Contas (027). Só leitura. O
 * isolamento vem do banco (RLS): de outra empresa, nada aparece.
 *
 * <p>Demanda 014c (RN-25): os ids dos turnos, a versão, o encerramento e o fim efetivo, os dias da
 * semana, os veículos contratados do fixo mensal, os tipos aceitos como conjunto e a situação do
 * cliente. O que já existia continua igual para quem já lê.
 */
public interface ContratosDaEmpresa {

	/** Todos os contratos, por número. */
	List<Resumo> listar();

	/**
	 * A idade máxima do veículo exigida por contrato (exigências, RN-5), pelo id do contrato; contrato
	 * sem exigência de idade fica de fora. Para a lista de ônibus (037a, RN-12).
	 */
	Map<UUID, Integer> idadesMaximas();

	/** Todos os clientes, com ou sem contrato, ativos e desativados, pelo nome (Financeiro, 030a). */
	List<Cliente> clientes();

	/** O contrato com o cliente, a cobrança, o reajuste, as exigências e os turnos. */
	Optional<Contrato> buscar(UUID id);

	/**
	 * Calculada pela vigência, pelo encerramento e pelo dia de hoje (014a RN-2, 014c RN-17): nunca
	 * gravada. "Vigente" vai do início ao fim efetivo, inclusive.
	 */
	enum Situacao {
		VIGENTE, A_INICIAR, ENCERRADO
	}

	/**
	 * Horários em "HH:mm". O fim pode ser no dia seguinte (ex.: C 22:00–06:00).
	 * @param id o turno, para as linhas, a escala e as viagens (014c RN-25)
	 */
	record Turno(UUID id, String codigo, String inicio, String fim) {
	}

	/**
	 * @param toleranciaAtrasoMin a tolerância de atraso do contrato, para quem lista atrasos acima dela
	 * @param vigenciaFim o fim da vigência original; o fim efetivo considera o encerramento (014c RN-15)
	 * @param encerramento a data de encerramento marcada, ou nula
	 * @param clienteAtivo o cliente não foi desativado (014c RN-6)
	 */
	record Resumo(UUID id, String numero, UUID clienteId, String cliente, String cidade, List<Turno> turnos,
			String diasDeOperacao, String cobrancaModelo, LocalDate vigenciaInicio, LocalDate vigenciaFim,
			Situacao situacao, int toleranciaAtrasoMin, LocalDate encerramento, LocalDate fimEfetivo,
			boolean clienteAtivo) {
	}

	/**
	 * @param ativo o cliente não foi desativado (014c RN-8): quem lança algo novo só oferece os ativos
	 * @param versao para a edição simultânea (014c RN-21)
	 */
	record Cliente(UUID id, String nome, String cnpj, String cidade, String contatoNome, String contatoCargo,
			String contatoTelefone, String contatoEmail, boolean ativo, int versao) {
	}

	/** Um tipo de veículo do fixo mensal: quantos o contrato cobra e o valor mensal de cada (014c RN-12). */
	record VeiculoContratado(String tipo, int quantidade, BigDecimal valorMensal) {
	}

	/**
	 * Os valores que não se aplicam ao modelo ficam nulos: "não se aplica" ou "sem glosa", nunca zero.
	 * @param veiculos os veículos contratados do fixo mensal (014c); vazio nos outros modelos
	 */
	record Cobranca(String modelo, BigDecimal valorMensalPorVeiculo, BigDecimal valorMensalMicro,
			BigDecimal valorMensalVan, BigDecimal valorPorViagem, BigDecimal valorPorKm, BigDecimal minimoMensal,
			BigDecimal valorViagemExtra, BigDecimal glosaViagemNaoRealizada, BigDecimal glosaAtraso,
			List<VeiculoContratado> veiculos) {
	}

	/** @param proximo a primeira data-base depois de hoje e do início da vigência (014c RN-13), calculada */
	record Reajuste(String indice, String dataBase, LocalDate proximo) {
	}

	/**
	 * @param tipoVeiculo o texto antigo ("onibus", "micro ou van"), enquanto a escala o ler
	 * @param tiposAceitos o mesmo como conjunto; vazio = qualquer tipo (014c RN-13)
	 */
	record Exigencias(Integer idadeMaximaVeiculoAnos, String tipoVeiculo, boolean arCondicionado,
			List<String> outras, Set<String> tiposAceitos) {
	}

	/**
	 * @param cobranca e {@code reajuste} são financeiro: quem não vê financeiro recebe nulos (RN-3)
	 * @param diasDaSemana 1 = segunda ... 7 = domingo (ISO), em ordem (014c RN-25)
	 * @param encerramento a data de encerramento marcada, ou nula; o contrato opera até o fim desse dia
	 * @param fimEfetivo a data de encerramento, se houver, senão o fim da vigência
	 */
	record Contrato(UUID id, String numero, String objeto, Cliente cliente, LocalDate vigenciaInicio,
			LocalDate vigenciaFim, Situacao situacao, String diasDeOperacao, int toleranciaAtrasoMin,
			List<Turno> turnos, Cobranca cobranca, Reajuste reajuste, Exigencias exigencias, int versao,
			List<Integer> diasDaSemana, LocalDate encerramento, String motivoDoEncerramento, LocalDate fimEfetivo) {

		/** O mesmo contrato sem os valores de cobrança, glosa e reajuste. */
		public Contrato semFinanceiro() {
			return new Contrato(id, numero, objeto, cliente, vigenciaInicio, vigenciaFim, situacao, diasDeOperacao,
					toleranciaAtrasoMin, turnos, null, null, exigencias, versao, diasDaSemana, encerramento,
					motivoDoEncerramento, fimEfetivo);
		}

	}

}
