package br.com.movia.empresas;

/**
 * Funcionalidade do Movia: o agrupamento das permissões (demanda 050a, RN-1). A 050e liga a funcionalidade ao
 * plano do cliente.
 */
public enum Funcionalidade {

	ONIBUS("Ônibus"),
	OPERADORES("Operadores"),
	ALERTAS_E_PENDENCIAS("Alertas e pendências"),
	ESCALA("Escala"),
	VIAGENS("Viagens"),
	OCORRENCIAS("Ocorrências"),
	RESUMO_DIARIO("Resumo diário"),
	IMPORTACAO_DE_PLANILHA("Importação de planilha"),
	CLIENTES_E_CONTRATOS("Clientes e contratos"),
	MEDICAO("Medição"),
	RELATORIOS("Relatórios"),
	MANUTENCAO("Manutenção"),
	MAPA("Mapa"),
	FINANCEIRO("Financeiro"),
	RENTABILIDADE("Rentabilidade"),
	FADIGA("Fadiga"),
	PONTO("Ponto");

	private final String rotulo;

	Funcionalidade(String rotulo) {
		this.rotulo = rotulo;
	}

	public String rotulo() {
		return rotulo;
	}

}
