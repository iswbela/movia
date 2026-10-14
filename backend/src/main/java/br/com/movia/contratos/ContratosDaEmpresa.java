package br.com.movia.contratos;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Contratos da empresa do contexto (demanda 014a, RN-5): a lista resumida e um contrato com os
 * turnos, para Linhas (014b), Viagens (018a), Medições (026) e Contas (027). Só leitura. O
 * isolamento vem do banco (RLS): de outra empresa, nada aparece.
 */
public interface ContratosDaEmpresa {

	/** Todos os contratos, por número. */
	List<Resumo> listar();

	/**
	 * A idade máxima do veículo exigida por contrato (exigências, RN-5), pelo id do contrato; contrato
	 * sem exigência de idade fica de fora. Para a lista de ônibus (037a, RN-12).
	 */
	Map<UUID, Integer> idadesMaximas();

	/** Todos os clientes, com ou sem contrato, pelo nome (Financeiro, 030a). */
	List<Cliente> clientes();

	/** O contrato com o cliente, a cobrança, o reajuste, as exigências e os turnos. */
	Optional<Contrato> buscar(UUID id);

	/** Calculada pela vigência e pelo dia de hoje (RN-2): nunca gravada. */
	enum Situacao {
		VIGENTE, A_INICIAR, ENCERRADO
	}

	/** Horários em "HH:mm". O fim pode ser no dia seguinte (ex.: C 22:00–06:00). */
	record Turno(String codigo, String inicio, String fim) {
	}

	/** @param toleranciaAtrasoMin a tolerância de atraso do contrato, para quem lista atrasos acima dela */
	record Resumo(UUID id, String numero, UUID clienteId, String cliente, String cidade, List<Turno> turnos,
			String diasDeOperacao, String cobrancaModelo, LocalDate vigenciaInicio, LocalDate vigenciaFim,
			Situacao situacao, int toleranciaAtrasoMin) {
	}

	record Cliente(UUID id, String nome, String cnpj, String cidade, String contatoNome, String contatoCargo,
			String contatoTelefone, String contatoEmail) {
	}

	/** Os valores que não se aplicam ao modelo ficam nulos. */
	record Cobranca(String modelo, BigDecimal valorMensalPorVeiculo, BigDecimal valorMensalMicro,
			BigDecimal valorMensalVan, BigDecimal valorPorViagem, BigDecimal valorPorKm, BigDecimal minimoMensal,
			BigDecimal valorViagemExtra, BigDecimal glosaViagemNaoRealizada, BigDecimal glosaAtraso) {
	}

	record Reajuste(String indice, String dataBase, LocalDate proximo) {
	}

	record Exigencias(Integer idadeMaximaVeiculoAnos, String tipoVeiculo, boolean arCondicionado,
			List<String> outras) {
	}

	/**
	 * @param cobranca e {@code reajuste} são financeiro: quem não vê financeiro recebe nulos (RN-3)
	 */
	record Contrato(UUID id, String numero, String objeto, Cliente cliente, LocalDate vigenciaInicio,
			LocalDate vigenciaFim, Situacao situacao, String diasDeOperacao, int toleranciaAtrasoMin,
			List<Turno> turnos, Cobranca cobranca, Reajuste reajuste, Exigencias exigencias) {

		/** O mesmo contrato sem os valores de cobrança, glosa e reajuste. */
		public Contrato semFinanceiro() {
			return new Contrato(id, numero, objeto, cliente, vigenciaInicio, vigenciaFim, situacao, diasDeOperacao,
					toleranciaAtrasoMin, turnos, null, null, exigencias);
		}

	}

}
