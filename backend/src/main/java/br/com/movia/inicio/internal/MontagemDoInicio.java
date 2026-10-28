package br.com.movia.inicio.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import org.springframework.stereotype.Service;

import br.com.movia.empresas.EmpresaAtual;
import br.com.movia.empresas.Acesso;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.ContribuicaoDoInicio.Bloco;
import br.com.movia.inicio.ContribuicaoDoInicio.Faixa;
import br.com.movia.inicio.ContribuicaoDoInicio.Fato;
import br.com.movia.inicio.ContribuicaoDoInicio.Item;
import br.com.movia.inicio.ContribuicaoDoInicio.Linha;
import br.com.movia.inicio.ContribuicaoDoInicio.Marca;
import br.com.movia.inicio.ContribuicaoDoInicio.MiniMapa;
import br.com.movia.inicio.ContribuicaoDoInicio.Numero;
import br.com.movia.inicio.ContribuicaoDoInicio.PedidoDoInicio;
import br.com.movia.inicio.ContribuicaoDoInicio.Severidade;
import br.com.movia.inicio.ContribuicaoDoInicio.TipoDoFato;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Monta o Início para o perfil da sessão (RN-1 a RN-3 da 019a; lugares do Home v2, 031): pede a cada módulo a sua
 * contribuição, encaixa os blocos nos lugares do catálogo, junta os fatos do "Diário de hoje" (031b), marca
 * "em breve" o que não tem dono e tira o que o perfil não vê.
 */
@Service
class MontagemDoInicio {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	/**
	 * @param empresa os campos da 002, que a tela de carregamento e a casca já usam
	 * @param atualizadoEm hora da resposta ("atualizado às 06:40")
	 */
	record Inicio(EmpresaAtual.Identificacao empresa, Instant atualizadoEm, List<Cartao> cartoes) {
	}

	/**
	 * @param separado cada bloco num quadro próprio (Agora na operação)
	 * @param itens só em "Precisa de você agora" (o cartão "Precisa de atenção" e as Notificações)
	 * @param link para onde o cartão leva, quando não vem do bloco ("Precisa de atenção"); nulo quando não tem
	 */
	record Cartao(String chave, int ordem, String titulo, boolean separado, List<BlocoDoCartao> blocos,
			List<ItemDoCartao> itens, CatalogoDosLugares.LinkDoTitulo link) {
	}

	/**
	 * Bloco "em breve": sem número, sem detalhe e sem lista (CA-2).
	 * @param linhaDoTempo nula quando o bloco não tem faixa do dia (ADR-027, ampliado na 018a)
	 * @param mapa nulo quando o bloco não tem mini mapa (ADR-027, ampliado na 025)
	 * @param faixa nula quando o bloco não tem faixa de segmentos (ADR-027, ampliado no polimento do Início)
	 * @param diario as linhas do "Diário de hoje", da mais recente para a mais antiga (031b); nulo nos outros
	 *        blocos, lista vazia quando nada foi registrado hoje
	 */
	record BlocoDoCartao(String chave, String titulo, boolean emBreve, Numero principal, List<Numero> detalhes,
			List<Linha> lista, List<Marca> linhaDoTempo, MiniMapa mapa, Faixa faixa, List<LinhaDoDiario> diario) {

		static BlocoDoCartao emBreve(CatalogoDosLugares.BlocoEsperado b) {
			return new BlocoDoCartao(b.chave(), b.titulo(), true, null, List.of(), List.of(), null, null, null, null);
		}

		static BlocoDoCartao de(Bloco b, CatalogoDosLugares.BlocoEsperado esperado) {
			return new BlocoDoCartao(b.chave(), b.titulo() != null ? b.titulo() : esperado.titulo(), false,
					b.principal(), List.copyOf(b.detalhes()), List.copyOf(b.lista()),
					b.linhaDoTempo() == null ? null : List.copyOf(b.linhaDoTempo()), b.mapa(), b.faixa(), null);
		}

		static BlocoDoCartao doDiario(CatalogoDosLugares.BlocoEsperado b, List<LinhaDoDiario> linhas) {
			return new BlocoDoCartao(b.chave(), b.titulo(), false, null, List.of(), List.of(), null, null, null,
					List.copyOf(linhas));
		}

	}

	/**
	 * Uma linha do "Diário de hoje" (031b, RN-1): o ícone do tipo, "<b>{destaque}</b> {texto}", o selo e
	 * "Hoje, {hora}".
	 * @param hora "HH:mm" no horário de Brasília
	 */
	record LinhaDoDiario(String hora, TipoDoFato tipo, String destaque, String texto, String selo,
			Severidade corDoSelo) {
	}

	/**
	 * @param destaques os trechos do texto em negrito
	 * @param resumo a frase curta do item (031, RN-6)
	 */
	record ItemDoCartao(String rotulo, String texto, Severidade severidade, String acao, String rota,
			List<String> destaques, String resumo) {

		static ItemDoCartao de(Item i) {
			return new ItemDoCartao(i.rotulo(), i.texto(), i.severidade(), i.acao(), i.rota(), i.destaques(),
					i.resumo());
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

	Inicio montar(Acesso acesso) {
		return montar(acesso, Instant.now(relogio), false);
	}

	/**
	 * O Início de um perfil num instante, na empresa do contexto, sem depender da sessão (o resumo diário,
	 * 020).
	 * @param foraDoSistema o Início vai sair do sistema: sem dado sensível nos textos (020, RN-6)
	 */
	Inicio montar(Acesso acesso, Instant agora, boolean foraDoSistema) {
		LocalDate hoje = LocalDate.ofInstant(agora, FUSO);
		PedidoDoInicio pedido = new PedidoDoInicio(acesso, hoje, foraDoSistema);

		Map<String, Bloco> blocos = new HashMap<>();
		List<Item> itens = new ArrayList<>();
		List<Fato> fatos = new ArrayList<>();
		for (ContribuicaoDoInicio c : contribuicoes) {
			ContribuicaoDoInicio.Contribuicao parte = c.contribuir(pedido);
			for (Bloco b : parte.blocos()) {
				if (blocos.putIfAbsent(b.lugar() + "/" + b.chave(), b) != null) {
					throw new IllegalStateException("Dois donos para o bloco " + b.lugar() + "/" + b.chave());
				}
			}
			parte.precisaDeVoce().stream().filter(i -> LugaresDoInicio.ve(i.exige(), acesso)).forEach(itens::add);
			fatos.addAll(parte.diario());
		}
		itens.sort(ORDEM_DOS_ITENS);
		List<Item> juntos = juntarPorAssunto(itens);

		List<Cartao> cartoes = new ArrayList<>();
		for (CatalogoDosLugares.Lugar lugar : CatalogoDosLugares.lugares(acesso)) {
			if (!LugaresDoInicio.ve(lugar.exige(), acesso)) {
				continue;
			}
			List<BlocoDoCartao> doLugar = new ArrayList<>();
			for (CatalogoDosLugares.BlocoEsperado esperado : lugar.blocos()) {
				if (!LugaresDoInicio.ve(esperado.exige(), acesso)) {
					continue;
				}
				if (LugaresDoInicio.DIARIO_DE_HOJE.equals(lugar.chave())
						&& LugaresDoInicio.BLOCO_DIARIO.equals(esperado.chave())) {
					doLugar.add(BlocoDoCartao.doDiario(esperado, diario(fatos, acesso, hoje)));
					continue;
				}
				Bloco b = blocos.get(lugar.chave() + "/" + esperado.chave());
				if (b == null) {
					doLugar.add(BlocoDoCartao.emBreve(esperado));
				}
				else if (LugaresDoInicio.ve(b.exige(), acesso)) {
					doLugar.add(BlocoDoCartao.de(b, esperado));
				}
			}
			List<ItemDoCartao> doCartao = LugaresDoInicio.PRECISA_DE_VOCE.equals(lugar.chave())
					? juntos.stream().map(ItemDoCartao::de).toList() : List.of();
			cartoes.add(new Cartao(lugar.chave(), lugar.ordem(), lugar.titulo(), lugar.separado(), doLugar, doCartao,
					lugar.link()));
		}
		return new Inicio(empresa.identificacao(), agora, cartoes);
	}

	/**
	 * O "Diário de hoje" (031b, RN-2 a RN-5): só os fatos de hoje que o perfil vê; o mesmo fato visto por dois
	 * módulos ({@link Fato#assunto()}) fica uma vez, com o tipo que vem antes (o atraso da viagem, e não a
	 * ocorrência de atraso; a quebra, e não o aviso ligado a ela); do mais recente para o mais antigo e, na
	 * mesma hora, na ordem dos tipos.
	 */
	static List<LinhaDoDiario> diario(List<Fato> fatos, Acesso acesso, LocalDate hoje) {
		List<Fato> deHoje = fatos.stream()
			.filter(f -> LugaresDoInicio.ve(f.exige(), acesso))
			.filter(f -> f.quando() != null && f.quando().toLocalDate().equals(hoje))
			.sorted(Comparator.comparing(Fato::tipo))
			.toList();
		Set<String> assuntos = new HashSet<>();
		List<Fato> unicos = new ArrayList<>();
		for (Fato f : deHoje) {
			if (f.assunto() == null || assuntos.add(f.assunto())) {
				unicos.add(f);
			}
		}
		unicos.sort(Comparator.comparing(Fato::quando).reversed().thenComparing(Fato::tipo));
		return unicos.stream()
			.map(f -> new LinhaDoDiario(f.quando().format(HORA), f.tipo(), f.destaque(), f.texto(), f.selo(),
					f.corDoSelo()))
			.toList();
	}

	/** Por severidade e, na mesma severidade, do mais antigo para o mais novo. */
	static final Comparator<Item> ORDEM_DOS_ITENS = Comparator.comparing(Item::severidade)
		.thenComparing(Item::desde, Comparator.nullsLast(Comparator.naturalOrder()));

	/**
	 * Itens do mesmo assunto (o mesmo ônibus, o mesmo motorista) viram um cartão só, no lugar do primeiro
	 * deles na ordem: o rótulo, o resumo, a severidade e o {@code desde} do primeiro; o texto do primeiro seguido da
	 * continuação dos outros; os destaques de todos; a ação do mais recente, que é o problema de agora (ex.:
	 * o documento venceu ontem e a escala de hoje leva à escala). Recebe os itens já ordenados.
	 */
	static List<Item> juntarPorAssunto(List<Item> ordenados) {
		Map<String, List<Item>> porAssunto = new LinkedHashMap<>();
		List<Object> ordem = new ArrayList<>();
		for (Item i : ordenados) {
			if (i.assunto() == null) {
				ordem.add(i);
				continue;
			}
			List<Item> grupo = porAssunto.get(i.assunto());
			if (grupo == null) {
				grupo = new ArrayList<>();
				porAssunto.put(i.assunto(), grupo);
				ordem.add(i.assunto());
			}
			grupo.add(i);
		}
		List<Item> juntos = new ArrayList<>();
		for (Object o : ordem) {
			juntos.add(o instanceof Item i ? i : juntar(porAssunto.get((String) o)));
		}
		return juntos;
	}

	private static Item juntar(List<Item> grupo) {
		Item primeiro = grupo.getFirst();
		if (grupo.size() == 1) {
			return primeiro;
		}
		StringBuilder texto = new StringBuilder(primeiro.texto());
		LinkedHashSet<String> destaques = new LinkedHashSet<>(primeiro.destaques());
		Item maisRecente = primeiro;
		for (Item outro : grupo.subList(1, grupo.size())) {
			texto.append(' ').append(outro.continuacao() != null ? outro.continuacao() : outro.texto());
			destaques.addAll(outro.destaques());
			if (outro.desde() != null && (maisRecente.desde() == null || outro.desde().isAfter(maisRecente.desde()))) {
				maisRecente = outro;
			}
		}
		return new Item(primeiro.rotulo(), texto.toString(), primeiro.severidade(), maisRecente.acao(),
				maisRecente.rota(), primeiro.desde(), primeiro.exige(), List.copyOf(destaques), primeiro.assunto(),
				null, primeiro.resumo());
	}

}
