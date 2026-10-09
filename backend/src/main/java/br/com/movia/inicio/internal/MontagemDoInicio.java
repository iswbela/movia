package br.com.movia.inicio.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.stereotype.Service;

import br.com.movia.empresas.EmpresaAtual;
import br.com.movia.empresas.Perfil;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.ContribuicaoDoInicio.Bloco;
import br.com.movia.inicio.ContribuicaoDoInicio.Item;
import br.com.movia.inicio.ContribuicaoDoInicio.Linha;
import br.com.movia.inicio.ContribuicaoDoInicio.Marca;
import br.com.movia.inicio.ContribuicaoDoInicio.MiniMapa;
import br.com.movia.inicio.ContribuicaoDoInicio.Numero;
import br.com.movia.inicio.ContribuicaoDoInicio.PedidoDoInicio;
import br.com.movia.inicio.ContribuicaoDoInicio.Severidade;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Monta o Início para o perfil da sessão (RN-1 a RN-3 da 019a): pede a cada módulo a sua
 * contribuição, encaixa os blocos nos lugares do catálogo, marca "em breve" o que não tem dono e
 * tira o que o perfil não vê.
 */
@Service
class MontagemDoInicio {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	/**
	 * @param empresa os campos da 002, que a tela de carregamento e a casca já usam
	 * @param atualizadoEm hora da resposta ("atualizado às 06:40")
	 */
	record Inicio(EmpresaAtual.Identificacao empresa, Instant atualizadoEm, List<Cartao> cartoes) {
	}

	/**
	 * @param separado cada bloco num cartão próprio
	 * @param itens só em "Precisa de você agora"
	 */
	record Cartao(String chave, int ordem, String titulo, boolean separado, List<BlocoDoCartao> blocos,
			List<ItemDoCartao> itens) {
	}

	/**
	 * Bloco "em breve": sem número, sem detalhe e sem lista (CA-2).
	 * @param linhaDoTempo nula quando o bloco não tem faixa do dia (ADR-027, ampliado na 018a)
	 * @param mapa nulo quando o bloco não tem mini mapa (ADR-027, ampliado na 025)
	 */
	record BlocoDoCartao(String chave, String titulo, boolean emBreve, Numero principal, List<Numero> detalhes,
			List<Linha> lista, List<Marca> linhaDoTempo, MiniMapa mapa) {

		static BlocoDoCartao emBreve(CatalogoDosLugares.BlocoEsperado b) {
			return new BlocoDoCartao(b.chave(), b.titulo(), true, null, List.of(), List.of(), null, null);
		}

		static BlocoDoCartao de(Bloco b, CatalogoDosLugares.BlocoEsperado esperado) {
			return new BlocoDoCartao(b.chave(), b.titulo() != null ? b.titulo() : esperado.titulo(), false,
					b.principal(), List.copyOf(b.detalhes()), List.copyOf(b.lista()),
					b.linhaDoTempo() == null ? null : List.copyOf(b.linhaDoTempo()), b.mapa());
		}

	}

	record ItemDoCartao(String rotulo, String texto, Severidade severidade, String acao, String rota) {

		static ItemDoCartao de(Item i) {
			return new ItemDoCartao(i.rotulo(), i.texto(), i.severidade(), i.acao(), i.rota());
		}

	}

	private final List<ContribuicaoDoInicio> contribuicoes;
	private final EmpresaAtual empresa;
	private final Clock relogio;

	MontagemDoInicio(List<ContribuicaoDoInicio> contribuicoes, EmpresaAtual empresa, Optional<Clock> relogio) {
		this.contribuicoes = contribuicoes;
		this.empresa = empresa;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	Inicio montar(Perfil perfil) {
		Instant agora = Instant.now(relogio);
		LocalDate hoje = LocalDate.ofInstant(agora, FUSO);
		PedidoDoInicio pedido = new PedidoDoInicio(perfil, hoje);

		Map<String, Bloco> blocos = new HashMap<>();
		List<Item> itens = new ArrayList<>();
		for (ContribuicaoDoInicio c : contribuicoes) {
			ContribuicaoDoInicio.Contribuicao parte = c.contribuir(pedido);
			for (Bloco b : parte.blocos()) {
				if (blocos.putIfAbsent(b.lugar() + "/" + b.chave(), b) != null) {
					throw new IllegalStateException("Dois donos para o bloco " + b.lugar() + "/" + b.chave());
				}
			}
			parte.precisaDeVoce().stream().filter(i -> i.perfis().contains(perfil)).forEach(itens::add);
		}
		itens.sort(Comparator.comparing(Item::severidade)
			.thenComparing(Item::desde, Comparator.nullsLast(Comparator.naturalOrder())));

		List<Cartao> cartoes = new ArrayList<>();
		for (CatalogoDosLugares.Lugar lugar : CatalogoDosLugares.lugares(hoje)) {
			if (!lugar.perfis().contains(perfil)) {
				continue;
			}
			List<BlocoDoCartao> doLugar = new ArrayList<>();
			for (CatalogoDosLugares.BlocoEsperado esperado : lugar.blocos()) {
				if (!esperado.perfis().contains(perfil)) {
					continue;
				}
				Bloco b = blocos.get(lugar.chave() + "/" + esperado.chave());
				if (b == null) {
					doLugar.add(BlocoDoCartao.emBreve(esperado));
				}
				else if (b.perfis().contains(perfil)) {
					doLugar.add(BlocoDoCartao.de(b, esperado));
				}
			}
			List<ItemDoCartao> doCartao = LugaresDoInicio.PRECISA_DE_VOCE.equals(lugar.chave())
					? itens.stream().map(ItemDoCartao::de).toList() : List.of();
			cartoes.add(new Cartao(lugar.chave(), lugar.ordem(), lugar.titulo(), lugar.separado(), doLugar, doCartao));
		}
		return new Inicio(empresa.identificacao(), agora, cartoes);
	}

}
