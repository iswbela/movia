package br.com.movia.empresas;

import java.util.Arrays;
import java.util.List;
import java.util.Optional;

import static br.com.movia.empresas.Funcionalidade.*;

/**
 * Catálogo de permissões (demanda 050a, RN-1, ADR-047): fixo, entregue com o sistema. Uma permissão só existe se o
 * código a confere, e cada uma pertence a uma funcionalidade. O código ({@code snake_case}) é o que fica gravado nos
 * perfis ({@code movia.perfil_permissao}) e é a autoridade do Spring Security ({@code hasAuthority('gerar_os')}).
 */
public enum Permissao {

	ACESSAR_ONIBUS(ONIBUS, "Acessar ônibus", "Lista e ficha do ônibus, com Documentos, Problemas e consertos e Custos."),
	EDITAR_ONIBUS(ONIBUS, "Editar ônibus", "Novo, editar, desativar, reativar e documentos do ônibus."),
	ACESSAR_OPERADORES(OPERADORES, "Acessar operadores",
			"Lista e ficha dos motoristas, documentos e ausências; ver o motorista em avisos, ocorrências e alertas."),
	EDITAR_OPERADORES(OPERADORES, "Editar operadores", "Novo, editar, desativar, reativar e documentos do motorista."),
	REGISTRAR_AUSENCIAS(OPERADORES, "Registrar ausências",
			"Lançar e cancelar folga, férias e afastamento; afastar pelo alerta."),
	MOSTRAR_DADOS_SENSIVEIS(OPERADORES, "Mostrar dados sensíveis", "Mostrar CPF, CNH, RENAVAM, chassi e laudo."),
	ACESSAR_ALERTAS(ALERTAS_E_PENDENCIAS, "Acessar alertas", "Alertas, sino e painel do aviso."),
	REPORTAR_PROBLEMA(ALERTAS_E_PENDENCIAS, "Reportar um problema", "Avisar um problema de ônibus ou motorista."),
	TRATAR_AVISOS(ALERTAS_E_PENDENCIAS, "Tratar avisos", "Assumir, trocar o responsável, resolver e cancelar aviso."),
	CONFERIR_PRAZOS(ALERTAS_E_PENDENCIAS, "Conferir prazos", "Conferir os prazos agora."),
	ACESSAR_ESCALA(ESCALA, "Acessar escala", "Escala do dia."),
	ALTERAR_ESCALA(ESCALA, "Alterar escala", "Trocar, aplicar sugestão e enviar as alterações."),
	ACESSAR_VIAGENS(VIAGENS, "Acessar viagens", "Viagens e a aba Viagens do ônibus."),
	ALTERAR_VIAGENS(VIAGENS, "Alterar viagens",
			"Criar, editar, corrigir, cancelar, não realizada, excluir e confirmar realizadas."),
	EXCLUIR_VIAGENS_REALIZADAS(VIAGENS, "Excluir viagens que já aconteceram",
			"Excluir, com motivo, a viagem que já aconteceu."),
	ACESSAR_OCORRENCIAS(OCORRENCIAS, "Acessar ocorrências", "Ocorrências."),
	RECEBER_RESUMO_DIARIO(RESUMO_DIARIO, "Receber o resumo diário", "Escolha no menu do nome e e-mail do resumo."),
	IMPORTAR_PLANILHAS(IMPORTACAO_DE_PLANILHA, "Importar planilhas", "Importar planilha de ônibus e de motoristas."),
	ACESSAR_CLIENTES(CLIENTES_E_CONTRATOS, "Acessar clientes",
			"Clientes, contratos, linhas, pontos, escala padrão e passageiros."),
	EDITAR_CONTRATOS(CLIENTES_E_CONTRATOS, "Editar contratos", "Criar, editar e encerrar clientes e contratos."),
	EDITAR_LINHAS(CLIENTES_E_CONTRATOS, "Editar linhas", "Criar e editar linhas, pontos e escala padrão."),
	ACESSAR_MEDICOES(MEDICAO, "Acessar medições", "Lista e detalhe das medições."),
	CONDUZIR_MEDICOES(MEDICAO, "Conduzir medições",
			"Conferência, abono de glosa, prévia, envio, aprovação e nota fiscal."),
	ACESSAR_RELATORIOS(RELATORIOS, "Acessar relatórios", "Relatórios do mês por cliente."),
	ACESSAR_MANUTENCAO(MANUTENCAO, "Acessar manutenção", "Manutenção: quadro e plano."),
	GERAR_OS(MANUTENCAO, "Gerar OS", "Abrir, editar, mover, concluir, cancelar e reabrir OS; abrir conserto."),
	ACESSAR_MAPA(MAPA, "Acessar mapa", "Mapa."),
	ACESSAR_FINANCEIRO(FINANCEIRO, "Acessar financeiro", "Financeiro: visão, contas e caixa."),
	LANCAR_CONTAS(FINANCEIRO, "Lançar contas", "Lançar, editar, baixar e cancelar contas; cobrança pelo WhatsApp."),
	ACESSAR_RENTABILIDADE(RENTABILIDADE, "Acessar rentabilidade",
			"Rentabilidade: seção do Financeiro e gaveta do contrato."),
	ACESSAR_FADIGA(FADIGA, "Acessar fadiga", "Fadiga: lista, evento e descanso."),
	TRATAR_FADIGA(FADIGA, "Tratar fadiga", "Tratar o evento de fadiga."),
	ACESSAR_PONTO(PONTO, "Acessar ponto", "Ponto e espelho."),
	AJUSTAR_PONTO(PONTO, "Ajustar ponto", "Importar o arquivo do relógio e ajustar batidas."),
	FECHAR_MES_DO_PONTO(PONTO, "Fechar o mês do ponto", "Fechar o mês."),
	REABRIR_MES_DO_PONTO(PONTO, "Reabrir o mês do ponto", "Reabrir o mês.");

	private final Funcionalidade funcionalidade;
	private final String rotulo;
	private final String descricao;

	Permissao(Funcionalidade funcionalidade, String rotulo, String descricao) {
		this.funcionalidade = funcionalidade;
		this.rotulo = rotulo;
		this.descricao = descricao;
	}

	/** Código gravado e autoridade do Spring Security, ex.: {@code gerar_os}. */
	public String codigo() {
		return name().toLowerCase(java.util.Locale.ROOT);
	}

	public Funcionalidade funcionalidade() {
		return funcionalidade;
	}

	public String rotulo() {
		return rotulo;
	}

	public String descricao() {
		return descricao;
	}

	public static Optional<Permissao> doCodigo(String codigo) {
		return Arrays.stream(values()).filter(p -> p.codigo().equals(codigo)).findFirst();
	}

	/** É a permissão de acesso da funcionalidade ({@code acessar_*}), da qual as outras dela dependem (050b, RN-5). */
	public boolean acesso() {
		return codigo().startsWith("acessar_");
	}

	/**
	 * A permissão de acesso que esta exige (050b, RN-5): a {@code acessar_*} da mesma funcionalidade; vazia para a
	 * própria permissão de acesso e nas funcionalidades sem uma (o resumo diário, a importação).
	 */
	public Optional<Permissao> exige() {
		if (acesso()) {
			return Optional.empty();
		}
		return Arrays.stream(values()).filter(p -> p.funcionalidade == funcionalidade && p.acesso()).findFirst();
	}

	/** Os códigos de todo o catálogo, na ordem dele: o que o perfil Administrador tem (RN-6). */
	public static List<String> catalogo() {
		return Arrays.stream(values()).map(Permissao::codigo).toList();
	}

}
