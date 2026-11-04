package br.com.movia.empresas;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;

/**
 * Funcionalidade do Movia: o agrupamento das permissões (demanda 050a, RN-1) e o que o plano do cliente libera
 * (demanda 050e). O catálogo é fixo, entregue com o sistema: o código não muda, e o nome exibido e a descrição ficam
 * no banco ({@code movia.funcionalidade}), editáveis pelo admin Movia. O rótulo daqui é o nome de partida.
 */
public enum Funcionalidade {

	/** Sempre incluída em todo plano (050e, RN-1); não tem permissão (050a, RN-3). */
	INICIO("Início"),
	ONIBUS("Ônibus"),
	OPERADORES("Operadores e documentos"),
	ALERTAS_E_PENDENCIAS("Alertas e pendências"),
	ESCALA("Escala"),
	VIAGENS("Viagens"),
	OCORRENCIAS("Ocorrências"),
	RESUMO_DIARIO("Resumo diário"),
	IMPORTACAO_DE_PLANILHA("Importação de planilha"),
	CLIENTES_E_CONTRATOS("Clientes, contratos e linhas"),
	MEDICAO("Medição com glosas"),
	RELATORIOS("Relatórios ao cliente"),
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

	/** Código gravado no plano ({@code movia.plano_funcionalidade}), ex.: {@code alertas_e_pendencias}. */
	public String codigo() {
		return name().toLowerCase(Locale.ROOT);
	}

	public static Optional<Funcionalidade> doCodigo(String codigo) {
		return Arrays.stream(values()).filter(f -> f.codigo().equals(codigo)).findFirst();
	}

}
