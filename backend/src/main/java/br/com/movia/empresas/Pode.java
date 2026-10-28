package br.com.movia.empresas;

/**
 * Expressões do {@code @PreAuthorize} (demanda 050a): uma por permissão do catálogo ({@link Permissao}), mais as
 * exclusivas do perfil Administrador (Usuários e Configurações, RN-3) e do admin Movia (Plataforma, 046). Os
 * controladores usam estas constantes, nunca {@code hasAnyRole} escrito à mão.
 */
public final class Pode {

	/** Perfil Administrador do cliente ou admin Movia (RN-3, RN-6 e RN-7). */
	public static final String ADMINISTRAR = "hasRole('ADMINISTRADOR')";

	/** Só o admin Movia, a marca de admin do sistema (046; ADR-021). Não é o Administrador do cliente. */
	public static final String ADMIN_MOVIA = "hasRole('ADMIN_DO_SISTEMA')";

	public static final String ACESSAR_ONIBUS = "hasAuthority('acessar_onibus')";
	public static final String EDITAR_ONIBUS = "hasAuthority('editar_onibus')";
	public static final String ACESSAR_OPERADORES = "hasAuthority('acessar_operadores')";
	public static final String EDITAR_OPERADORES = "hasAuthority('editar_operadores')";
	public static final String REGISTRAR_AUSENCIAS = "hasAuthority('registrar_ausencias')";
	public static final String MOSTRAR_DADOS_SENSIVEIS = "hasAuthority('mostrar_dados_sensiveis')";
	public static final String ACESSAR_ALERTAS = "hasAuthority('acessar_alertas')";
	public static final String REPORTAR_PROBLEMA = "hasAuthority('reportar_problema')";
	public static final String TRATAR_AVISOS = "hasAuthority('tratar_avisos')";
	public static final String CONFERIR_PRAZOS = "hasAuthority('conferir_prazos')";
	public static final String ACESSAR_ESCALA = "hasAuthority('acessar_escala')";
	public static final String ALTERAR_ESCALA = "hasAuthority('alterar_escala')";
	public static final String ACESSAR_VIAGENS = "hasAuthority('acessar_viagens')";
	public static final String ALTERAR_VIAGENS = "hasAuthority('alterar_viagens')";
	public static final String EXCLUIR_VIAGENS_REALIZADAS = "hasAuthority('excluir_viagens_realizadas')";
	public static final String ACESSAR_OCORRENCIAS = "hasAuthority('acessar_ocorrencias')";
	public static final String RECEBER_RESUMO_DIARIO = "hasAuthority('receber_resumo_diario')";
	public static final String IMPORTAR_PLANILHAS = "hasAuthority('importar_planilhas')";
	public static final String ACESSAR_CLIENTES = "hasAuthority('acessar_clientes')";
	public static final String EDITAR_CONTRATOS = "hasAuthority('editar_contratos')";
	public static final String EDITAR_LINHAS = "hasAuthority('editar_linhas')";
	public static final String ACESSAR_MEDICOES = "hasAuthority('acessar_medicoes')";
	public static final String CONDUZIR_MEDICOES = "hasAuthority('conduzir_medicoes')";
	public static final String ACESSAR_RELATORIOS = "hasAuthority('acessar_relatorios')";
	public static final String ACESSAR_MANUTENCAO = "hasAuthority('acessar_manutencao')";
	public static final String GERAR_OS = "hasAuthority('gerar_os')";
	public static final String ACESSAR_MAPA = "hasAuthority('acessar_mapa')";
	public static final String ACESSAR_FINANCEIRO = "hasAuthority('acessar_financeiro')";
	public static final String LANCAR_CONTAS = "hasAuthority('lancar_contas')";
	public static final String ACESSAR_RENTABILIDADE = "hasAuthority('acessar_rentabilidade')";
	public static final String ACESSAR_FADIGA = "hasAuthority('acessar_fadiga')";
	public static final String TRATAR_FADIGA = "hasAuthority('tratar_fadiga')";
	public static final String ACESSAR_PONTO = "hasAuthority('acessar_ponto')";
	public static final String AJUSTAR_PONTO = "hasAuthority('ajustar_ponto')";
	public static final String FECHAR_MES_DO_PONTO = "hasAuthority('fechar_mes_do_ponto')";
	public static final String REABRIR_MES_DO_PONTO = "hasAuthority('reabrir_mes_do_ponto')";

	private Pode() {
	}

}
