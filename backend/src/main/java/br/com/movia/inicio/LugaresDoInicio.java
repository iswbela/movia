package br.com.movia.inicio;

import java.util.Set;

import br.com.movia.empresas.Perfil;

/**
 * Chaves dos 6 lugares do Início (design Home v2, demanda 031) e dos blocos de cada um, na ordem da
 * tela, e os grupos de perfis mais usados (ADR-027). Para acender um bloco, a contribuição usa estas
 * chaves.
 */
public final class LugaresDoInicio {

	/** 0: itens de vários módulos: o cartão "Precisa de atenção" e as Notificações. */
	public static final String PRECISA_DE_VOCE = "precisa-de-voce";
	/** 1: bloco {@link #BLOCO_VIAGENS} (018a): "10 de 53 feitas". */
	public static final String VIAGENS_DE_HOJE = "viagens-de-hoje";
	/** 2: bloco {@link #BLOCO_FROTA}: "15 de 18 prontos". */
	public static final String FROTA = "frota";
	/** 3: bloco {@link #BLOCO_VENCIMENTOS} (016a): "4 vencidos". */
	public static final String VENCIMENTOS = "vencimentos";
	/**
	 * 4: os quadros de um número: {@link #BLOCO_EM_VIAGEM}, {@link #BLOCO_ATRASADAS}, {@link #BLOCO_PARADOS}
	 * e {@link #BLOCO_RESERVA} (sem a manutenção).
	 */
	public static final String AGORA_NA_OPERACAO = "agora-na-operacao";
	/**
	 * 5: bloco {@link #BLOCO_DIARIO}, montado pelo {@code inicio} com os fatos de todos os módulos
	 * ({@code Contribuicao.diario}, 031b).
	 */
	public static final String DIARIO_DE_HOJE = "diario-de-hoje";

	public static final String BLOCO_VIAGENS = "viagens";
	public static final String BLOCO_FROTA = "frota";
	public static final String BLOCO_VENCIMENTOS = "vencimentos";
	public static final String BLOCO_EM_VIAGEM = "em-viagem";
	public static final String BLOCO_ATRASADAS = "atrasadas";
	public static final String BLOCO_PARADOS = "parados";
	public static final String BLOCO_RESERVA = "reserva";
	public static final String BLOCO_DIARIO = "diario";

	/** Os 5 perfis da gestão. */
	public static final Set<Perfil> GESTAO = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.ADMINISTRATIVO,
			Perfil.TRAFEGO, Perfil.MANUTENCAO);
	/** Quem vê os motoristas: a gestão sem a manutenção (013a, RN-11). */
	public static final Set<Perfil> SEM_MANUTENCAO = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR,
			Perfil.ADMINISTRATIVO, Perfil.TRAFEGO);

	private LugaresDoInicio() {
	}

}
