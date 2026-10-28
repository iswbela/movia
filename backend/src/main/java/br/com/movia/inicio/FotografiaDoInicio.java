package br.com.movia.inicio;

import java.time.Instant;
import java.util.List;

import br.com.movia.empresas.Acesso;
import br.com.movia.inicio.ContribuicaoDoInicio.Severidade;

/**
 * O Início de um acesso (perfis e permissões, 050a) num instante, sem sessão, para o resumo diário (020, RN-4; ampliação da ADR-027). Usa as
 * mesmas contribuições do {@code GET /api/inicio}: um número só em todas as telas. Roda na empresa do contexto
 * (precisa de transação com empresa, como num job) e já sai sem dado sensível (RN-6).
 */
public interface FotografiaDoInicio {

	/**
	 * Os itens de "Precisa de você agora" que o perfil vê, na ordem do Início, e uma linha por cartão de "Hoje"
	 * (Viagens de hoje, Frota e Vencimentos) que o perfil vê e que já tem dono. Ficam fora os cartões "em breve",
	 * "Agora na operação" (às 05:00 não diz nada) e o "Diário de hoje".
	 */
	Fotografia fotografar(Acesso acesso, Instant agora);

	/**
	 * @param empresa nome da empresa no instante da fotografia
	 */
	record Fotografia(String empresa, List<ItemDaFotografia> precisaDeVoce, List<LinhaDaFotografia> hoje) {
	}

	/** Um item de "Precisa de você agora", com o rótulo e o texto do Início. */
	record ItemDaFotografia(String rotulo, String texto, Severidade severidade) {
	}

	/**
	 * Uma linha de "Hoje": "Frota: 15 de 18 prontos · 3 parados: 1009 (oficina), …".
	 * @param chave a do lugar no Início ({@link LugaresDoInicio#FROTA}, …)
	 * @param texto o número principal e os detalhes, escritos como no Início, separados por " · "
	 */
	record LinhaDaFotografia(String chave, String titulo, String texto) {
	}

}
