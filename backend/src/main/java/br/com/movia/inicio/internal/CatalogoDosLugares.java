package br.com.movia.inicio.internal;

import static br.com.movia.inicio.LugaresDoInicio.AGORA_NA_OPERACAO;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_ATRASADAS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_DIARIO;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_EM_VIAGEM;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_FROTA;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_PARADOS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_RESERVA;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_VENCIMENTOS;
import static br.com.movia.inicio.LugaresDoInicio.BLOCO_VIAGENS;
import static br.com.movia.inicio.LugaresDoInicio.DIARIO_DE_HOJE;
import static br.com.movia.inicio.LugaresDoInicio.FROTA;
import static br.com.movia.inicio.LugaresDoInicio.GESTAO;
import static br.com.movia.inicio.LugaresDoInicio.PRECISA_DE_VOCE;
import static br.com.movia.inicio.LugaresDoInicio.SEM_MANUTENCAO;
import static br.com.movia.inicio.LugaresDoInicio.VENCIMENTOS;
import static br.com.movia.inicio.LugaresDoInicio.VIAGENS_DE_HOJE;

import java.util.List;
import java.util.Set;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;

/**
 * Os 6 lugares do Início, na ordem do design Home v2 (demanda 031), com os blocos que cada um espera e
 * os perfis que veem. Bloco esperado sem contribuição sai "em breve", sem número.
 */
final class CatalogoDosLugares {

	/**
	 * @param separado cada bloco é desenhado como um quadro próprio (Agora na operação)
	 * @param link para onde o cartão inteiro leva; nulo quando o destino vem do bloco
	 */
	record Lugar(String chave, int ordem, String titulo, boolean separado, Set<Permissao> exige,
			List<BlocoEsperado> blocos, LinkDoTitulo link) {

		Lugar(String chave, int ordem, String titulo, boolean separado, Set<Permissao> exige,
				List<BlocoEsperado> blocos) {
			this(chave, ordem, titulo, separado, exige, blocos, null);
		}

	}

	/**
	 * Para onde o cartão leva: "Precisa de atenção" → {@code /escala}, como no design; para quem não abre a
	 * Escala (a manutenção), a âncora das Notificações ({@code #notificacoes}).
	 */
	record LinkDoTitulo(String texto, String rota) {
	}

	record BlocoEsperado(String chave, String titulo, Set<Permissao> exige) {
	}

	/** "Escala do dia", para quem abre a Escala (015a, RN-8). */
	static final LinkDoTitulo ESCALA = new LinkDoTitulo("Escala do dia", "/escala");
	/** A âncora das Notificações, para a manutenção. */
	static final LinkDoTitulo NOTIFICACOES = new LinkDoTitulo("Notificações", "#notificacoes");

	private CatalogoDosLugares() {
	}

	static List<Lugar> lugares(Acesso acesso) {
		return List.of(
				new Lugar(PRECISA_DE_VOCE, 0, "Precisa de atenção", false, GESTAO, List.of(),
						acesso.pode(Permissao.ACESSAR_ESCALA) ? ESCALA : NOTIFICACOES),
				new Lugar(VIAGENS_DE_HOJE, 1, "Viagens de hoje", false, GESTAO,
						List.of(new BlocoEsperado(BLOCO_VIAGENS, null, GESTAO))),
				new Lugar(FROTA, 2, "Frota", false, GESTAO, List.of(new BlocoEsperado(BLOCO_FROTA, null, GESTAO))),
				new Lugar(VENCIMENTOS, 3, "Vencimentos", false, GESTAO,
						List.of(new BlocoEsperado(BLOCO_VENCIMENTOS, null, GESTAO))),
				new Lugar(AGORA_NA_OPERACAO, 4, "Agora na operação", true, GESTAO,
						List.of(new BlocoEsperado(BLOCO_EM_VIAGEM, null, GESTAO),
								new BlocoEsperado(BLOCO_ATRASADAS, null, GESTAO),
								new BlocoEsperado(BLOCO_PARADOS, null, GESTAO),
								new BlocoEsperado(BLOCO_RESERVA, null, SEM_MANUTENCAO))),
				new Lugar(DIARIO_DE_HOJE, 5, "Diário de hoje", false, GESTAO,
						List.of(new BlocoEsperado(BLOCO_DIARIO, "Diário de hoje", GESTAO))));
	}

}
