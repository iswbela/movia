package br.com.movia.inicio;

import java.util.Set;

import br.com.movia.empresas.Perfil;

/**
 * Chaves dos 7 lugares do Início (design A1) e dos blocos de cada um, na ordem da tela, e os grupos
 * de perfis mais usados (ADR-027). Para acender um bloco, a contribuição usa estas chaves.
 */
public final class LugaresDoInicio {

	/** 0: itens de vários módulos; some quando não há itens. */
	public static final String PRECISA_DE_VOCE = "precisa-de-voce";
	/** 1: bloco {@link #BLOCO_VIAGENS} (018a). */
	public static final String VIAGENS_DE_HOJE = "viagens-de-hoje";
	/** 2: bloco {@link #BLOCO_EM_VIAGEM} (025). */
	public static final String EM_VIAGEM_AGORA = "em-viagem-agora";
	/** 3: blocos {@link #BLOCO_FROTA} e {@link #BLOCO_MOTORISTAS}, cada um num cartão. */
	public static final String FROTA_E_MOTORISTAS = "frota-e-motoristas";
	/** 4: blocos {@link #BLOCO_ALERTAS}, {@link #BLOCO_AVISOS} e {@link #BLOCO_OCORRENCIAS}. */
	public static final String ALERTAS_E_OCORRENCIAS = "alertas-e-ocorrencias";
	/** 5: bloco {@link #BLOCO_MEDICOES} (026); só {@link #FINANCEIRO}. */
	public static final String MES_ANTERIOR = "mes-anterior";
	/** 6: bloco {@link #BLOCO_CONTAS} (027); só {@link #FINANCEIRO}. */
	public static final String PROXIMOS_30_DIAS = "proximos-30-dias";

	public static final String BLOCO_VIAGENS = "viagens";
	public static final String BLOCO_EM_VIAGEM = "em-viagem";
	public static final String BLOCO_FROTA = "frota";
	public static final String BLOCO_MOTORISTAS = "motoristas";
	public static final String BLOCO_ALERTAS = "alertas";
	public static final String BLOCO_AVISOS = "avisos";
	public static final String BLOCO_OCORRENCIAS = "ocorrencias";
	public static final String BLOCO_MEDICOES = "medicoes";
	public static final String BLOCO_CONTAS = "contas";

	/** Os 5 perfis da gestão. */
	public static final Set<Perfil> GESTAO = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.ADMINISTRATIVO,
			Perfil.TRAFEGO, Perfil.MANUTENCAO);
	/** Quem vê os motoristas: a gestão sem a manutenção (013a, RN-11). */
	public static final Set<Perfil> SEM_MANUTENCAO = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR,
			Perfil.ADMINISTRATIVO, Perfil.TRAFEGO);
	/** Quem vê dinheiro: cartões 5 e 6. */
	public static final Set<Perfil> FINANCEIRO = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.ADMINISTRATIVO);

	private LugaresDoInicio() {
	}

}
