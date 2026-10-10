package br.com.movia.inicio.internal;

import static br.com.movia.inicio.LugaresDoInicio.ALERTAS_E_OCORRENCIAS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_ALERTAS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_AVISOS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_CONTAS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_EM_VIAGEM;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_FROTA;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_MEDICOES;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_MOTORISTAS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_OCORRENCIAS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_VIAGENS;
import static br.com.movia.inicio.LugaresDoInicio.EM_VIAGEM_AGORA;
import static br.com.movia.inicio.LugaresDoInicio.FINANCEIRO;
import static br.com.movia.inicio.LugaresDoInicio.FROTA_E_MOTORISTAS;
import static br.com.movia.inicio.LugaresDoInicio.GESTAO;
import static br.com.movia.inicio.LugaresDoInicio.MES_ANTERIOR;
import static br.com.movia.inicio.LugaresDoInicio.PRECISA_DE_VOCE;
import static br.com.movia.inicio.LugaresDoInicio.PROXIMOS_30_DIAS;
import static br.com.movia.inicio.LugaresDoInicio.SEM_MANUTENCAO;
import static br.com.movia.inicio.LugaresDoInicio.VIAGENS_DE_HOJE;

import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import br.com.movia.empresas.Perfil;

/**
 * Os 7 lugares do Início, na ordem do design A1 (plano acelerado, seção 3), com os blocos que cada
 * um espera e os perfis que veem. Bloco esperado sem contribuição sai "em breve", sem número.
 */
final class CatalogoDosLugares {

	/**
	 * @param separado cada bloco é desenhado como um cartão (Frota e Motoristas, lado a lado)
	 * @param link o link no título do cartão ("ver todos", "medições"); nulo quando não tem
	 */
	record Lugar(String chave, int ordem, String titulo, boolean separado, Set<Perfil> perfis,
			List<BlocoEsperado> blocos, LinkDoTitulo link) {

		Lugar(String chave, int ordem, String titulo, boolean separado, Set<Perfil> perfis,
				List<BlocoEsperado> blocos) {
			this(chave, ordem, titulo, separado, perfis, blocos, null);
		}

	}

	/** "ver todos" → {@code /alertas}, como no design A1. */
	record LinkDoTitulo(String texto, String rota) {
	}

	record BlocoEsperado(String chave, String titulo, Set<Perfil> perfis) {
	}

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private CatalogoDosLugares() {
	}

	static List<Lugar> lugares(LocalDate hoje) {
		return List.of(
				new Lugar(PRECISA_DE_VOCE, 0, "Precisa de você agora", false, GESTAO, List.of()),
				new Lugar(VIAGENS_DE_HOJE, 1, "Viagens de hoje", false, GESTAO,
						List.of(new BlocoEsperado(BLOCO_VIAGENS, null, GESTAO))),
				new Lugar(EM_VIAGEM_AGORA, 2, "Em viagem agora", false, GESTAO,
						List.of(new BlocoEsperado(BLOCO_EM_VIAGEM, null, GESTAO))),
				new Lugar(FROTA_E_MOTORISTAS, 3, "Frota e motoristas", true, GESTAO,
						List.of(new BlocoEsperado(BLOCO_FROTA, "Frota", GESTAO),
								new BlocoEsperado(BLOCO_MOTORISTAS, "Motoristas", SEM_MANUTENCAO))),
				new Lugar(ALERTAS_E_OCORRENCIAS, 4, "Alertas e ocorrências", false, GESTAO,
						List.of(new BlocoEsperado(BLOCO_ALERTAS, "Alertas", GESTAO),
								new BlocoEsperado(BLOCO_AVISOS, "Avisos", GESTAO),
								new BlocoEsperado(BLOCO_OCORRENCIAS, "Ocorrências abertas", GESTAO)),
						new LinkDoTitulo("ver todos", "/alertas")),
				new Lugar(MES_ANTERIOR, 5, mesAnterior(hoje), false, FINANCEIRO,
						List.of(new BlocoEsperado(BLOCO_MEDICOES, null, FINANCEIRO)),
						new LinkDoTitulo("medições", "/financeiro/medicoes")),
				new Lugar(PROXIMOS_30_DIAS, 6, "Próximos 30 dias", false, FINANCEIRO,
						List.of(new BlocoEsperado(BLOCO_CONTAS, null, FINANCEIRO)),
						new LinkDoTitulo("contas", "/financeiro/contas")));
	}

	/** "Setembro" em outubro. */
	static String mesAnterior(LocalDate hoje) {
		String nome = hoje.minusMonths(1).getMonth().getDisplayName(TextStyle.FULL_STANDALONE, PT_BR);
		return nome.substring(0, 1).toUpperCase(PT_BR) + nome.substring(1);
	}

}
