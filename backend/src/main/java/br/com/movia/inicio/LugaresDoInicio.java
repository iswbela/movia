package br.com.movia.inicio;

import java.util.Set;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;

/**
 * Chaves dos 6 lugares do Início (design Home v2, demanda 031) e dos blocos de cada um, na ordem da
 * tela, e as exigências de permissão mais usadas (ADR-027; 050a). Para acender um bloco, a contribuição usa estas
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

	/** Toda a gestão: não exige permissão (o Início não tem permissão, 050a RN-3). */
	public static final Set<Permissao> GESTAO = Set.of();
	/**
	 * Quem vê os motoristas: antes, a gestão sem a manutenção (013a, RN-11); desde a 050a, quem tem
	 * {@code acessar_operadores} (RN-10).
	 */
	public static final Set<Permissao> SEM_MANUTENCAO = Set.of(Permissao.ACESSAR_OPERADORES);

	/** Se quem tem este acesso vê o que exige estas permissões: precisa entrar na gestão e ter todas. */
	public static boolean ve(Set<Permissao> exige, Acesso acesso) {
		return acesso.gestao() && exige.stream().allMatch(acesso::pode);
	}

	private LugaresDoInicio() {
	}

}
