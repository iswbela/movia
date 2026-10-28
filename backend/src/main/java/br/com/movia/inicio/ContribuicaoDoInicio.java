package br.com.movia.inicio;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;

/**
 * O que um módulo mostra no Início (ADR-027). O módulo implementa esta interface num bean (por
 * exemplo, {@code FrotaNoInicio}) e o {@code inicio} recebe todas as implementações por injeção.
 *
 * <p>Regras do contrato:
 * <ul>
 * <li>roda na empresa da sessão: o isolamento vem do banco (RLS), como em qualquer consulta;</li>
 * <li>cada bloco tem um dono só: {@code lugar} e {@code chave} vêm de {@link LugaresDoInicio};</li>
 * <li>as permissões exigidas por cada bloco e cada item dizem quem os vê ({@link LugaresDoInicio#ve}); o
 * {@code inicio} filtra pelo acesso da sessão (050a). Se o conteúdo muda com as permissões (ex.: alertas sem os
 * motoristas para quem não vê operadores), use {@link PedidoDoInicio#acesso()};</li>
 * <li>nada de número inventado: o que o módulo ainda não sabe, ele não devolve. Bloco sem dono
 * aparece "em breve", sem número.</li>
 * </ul>
 */
public interface ContribuicaoDoInicio {

	Contribuicao contribuir(PedidoDoInicio pedido);

	/**
	 * @param acesso perfis e permissões da sessão na empresa (050a)
	 * @param hoje dia de hoje em {@code America/Sao_Paulo}, pelo relógio do sistema
	 * @param foraDoSistema o Início vai sair do sistema (o resumo diário por e-mail e o link público, 020): o
	 *        texto não cita dado sensível, como o tipo de documento com abertura registrada (RN-6)
	 */
	record PedidoDoInicio(Acesso acesso, LocalDate hoje, boolean foraDoSistema) {

		/** O Início da tela, o caso comum. */
		public PedidoDoInicio(Acesso acesso, LocalDate hoje) {
			this(acesso, hoje, false);
		}

	}

	/**
	 * Os blocos dos cartões, os itens de "Precisa de você agora" e os fatos do "Diário de hoje" de um módulo.
	 * @param diario os fatos de hoje do módulo (031b); o {@code inicio} junta os de todos os módulos no bloco
	 *        {@link LugaresDoInicio#BLOCO_DIARIO}
	 */
	record Contribuicao(List<Bloco> blocos, List<Item> precisaDeVoce, List<Fato> diario) {

		public static final Contribuicao VAZIA = new Contribuicao(List.of(), List.of(), List.of());

		public Contribuicao {
			diario = diario == null ? List.of() : List.copyOf(diario);
		}

		/** Sem fatos no diário, o caso de antes da 031b. */
		public Contribuicao(List<Bloco> blocos, List<Item> precisaDeVoce) {
			this(blocos, precisaDeVoce, List.of());
		}

	}

	/**
	 * De onde vem um fato do "Diário de hoje" (031b, RN-2): dá o ícone e a cor do ícone na tela e desempata
	 * os fatos da mesma hora, nesta ordem.
	 */
	enum TipoDoFato {

		/** Viagem concluída hoje acima da tolerância: relógio, laranja. */
		ATRASO,
		/** OS aberta hoje: chave, azul. */
		CONSERTO,
		/** Quebra ou acidente registrado hoje: alerta, vermelho. */
		QUEBRA,
		/** Outra ocorrência registrada hoje: pessoa, cinza. */
		OCORRENCIA,
		/** Problema avisado hoje: alerta, vermelho. */
		AVISO,
		/** Troca na escala de hoje: setas, verde. */
		TROCA

	}

	/**
	 * Um fato do "Diário de hoje" (031b): "<b>Linha 302</b> chegou 41 min atrasada · Atraso · Hoje, 06:31".
	 * Nada é gravado: o módulo lê o que já tem.
	 * @param quando dia e hora do fato no horário de Brasília; o {@code inicio} só mostra os de hoje
	 * @param destaque o começo da frase, em negrito ("Linha 302", "Conserto do 1009")
	 * @param texto o resto da frase, em cinza, sem texto livre ("chegou 41 min atrasada")
	 * @param selo "Atraso", "Em andamento", "Resolvido", …
	 * @param corDoSelo laranja ({@code CRITICO}), azul ({@code INFORMATIVO}), verde ({@code POSITIVO}),
	 *        vermelho ({@code BLOQUEANTE}) ou cinza ({@code NEUTRO})
	 * @param exige permissões que quem vê o fato precisa ter; vazio: toda a gestão
	 * @param assunto o mesmo fato visto por dois módulos ({@code viagem-<id>}, {@code ocorrencia-<id>}): fica só
	 *        o do tipo que vem antes em {@link TipoDoFato}. Nulo quando o fato não se repete
	 */
	record Fato(TipoDoFato tipo, LocalDateTime quando, String destaque, String texto, String selo,
			Severidade corDoSelo, Set<Permissao> exige, String assunto) {

		/** O atraso da viagem e a ocorrência de atraso ligada a ela. */
		public static String daViagem(UUID viagem) {
			return "viagem-" + viagem;
		}

		/** A ocorrência e o aviso ligado a ela (016c). */
		public static String daOcorrencia(UUID ocorrencia) {
			return "ocorrencia-" + ocorrencia;
		}

	}

	/**
	 * Um pedaço de um cartão.
	 * @param lugar chave do lugar ({@link LugaresDoInicio#FROTA}, …)
	 * @param chave chave do bloco no lugar ({@link LugaresDoInicio#BLOCO_FROTA}, …)
	 * @param titulo título do design; nulo usa o do catálogo
	 * @param principal número principal ("15 de 18 prontos"); nulo se o bloco não tem
	 * @param detalhes números menores, na ordem da tela; a tela os junta com " · " na descrição do cartão
	 *        ("4 em andamento · 2 chegaram atrasadas")
	 * @param lista linhas de texto (ex.: os 3 alertas mais urgentes)
	 * @param exige permissões que quem vê o bloco precisa ter; vazio: toda a gestão
	 * @param linhaDoTempo marcas de uma faixa do dia (ex.: as viagens de hoje pela saída prevista); nulo
	 *        quando o bloco não tem faixa, lista vazia quando tem a faixa sem marcas (018a)
	 * @param mapa mini mapa com marcadores (025); nulo quando o bloco não tem. Sem uso desde a 031
	 * @param faixa faixa de segmentos (polimento do Início); nula quando o bloco não tem. Sem uso desde a 031
	 */
	record Bloco(String lugar, String chave, String titulo, Numero principal, List<Numero> detalhes, List<Linha> lista,
			Set<Permissao> exige, List<Marca> linhaDoTempo, MiniMapa mapa, Faixa faixa) {

		/** Bloco com linha do tempo e mapa, sem faixa (025). */
		public Bloco(String lugar, String chave, String titulo, Numero principal, List<Numero> detalhes,
				List<Linha> lista, Set<Permissao> exige, List<Marca> linhaDoTempo, MiniMapa mapa) {
			this(lugar, chave, titulo, principal, detalhes, lista, exige, linhaDoTempo, mapa, null);
		}

		/** Bloco sem linha do tempo nem mapa, o caso comum. */
		public Bloco(String lugar, String chave, String titulo, Numero principal, List<Numero> detalhes,
				List<Linha> lista, Set<Permissao> exige) {
			this(lugar, chave, titulo, principal, detalhes, lista, exige, null, null, null);
		}

		/** Bloco com linha do tempo, sem mapa (018a). */
		public Bloco(String lugar, String chave, String titulo, Numero principal, List<Numero> detalhes,
				List<Linha> lista, Set<Permissao> exige, List<Marca> linhaDoTempo) {
			this(lugar, chave, titulo, principal, detalhes, lista, exige, linhaDoTempo, null, null);
		}

	}

	/**
	 * Um mini mapa de um bloco (025): a tela posiciona os marcadores pela caixa das coordenadas, sem
	 * fundo de mapa.
	 * @param legenda "posição estimada às 06:40"
	 * @param marcadores um por veículo; lista vazia quando não há nenhum
	 */
	record MiniMapa(String legenda, List<Marcador> marcadores) {
	}

	/**
	 * Uma faixa de segmentos iguais, os primeiros cheios (polimento do Início): "1 de 5 medições faturadas"
	 * vira 5 segmentos, 1 verde.
	 * @param total quantos segmentos
	 * @param cheios quantos, a partir do primeiro, ficam cheios
	 * @param legenda o número que a faixa mostra, escrito embaixo dela ("Só 1 de 5 medições foi faturada")
	 */
	record Faixa(int total, int cheios, Numero legenda) {
	}

	/**
	 * Um marcador do mini mapa.
	 * @param rotulo o prefixo do veículo ("1001")
	 * @param percentual do trajeto, de 0 a 100
	 */
	record Marcador(String rotulo, double latitude, double longitude, int percentual) {
	}

	/**
	 * Uma marca na linha do tempo de um bloco (018a).
	 * @param hora "HH:mm" no horário de Brasília; a tela posiciona a marca na faixa do dia
	 * @param severidade cor da marca
	 * @param texto descrição para leitores de tela ("007 · 05:10 · concluída com atraso")
	 */
	record Marca(String hora, Severidade severidade, String texto) {
	}

	/**
	 * Um número com o seu texto: a tela mostra "{valor} {rotulo}", ou "{valorFormatado} {rotulo}" quando
	 * o valor vem formatado.
	 * @param valor inteiro; para dinheiro e percentual, o valor arredondado (o texto vai em
	 *        {@code valorFormatado})
	 * @param rotulo já no singular ou no plural certo ("parado por documento", "parados por documento")
	 * @param link rota da lista já filtrada (ex.: {@code /onibus?situacao=parado}); nulo se
	 *        ainda não existe a lista
	 * @param valorFormatado o valor já escrito como a tela mostra ("R$ 410.535,00", "99,1%", "Só 1 de 5");
	 *        nulo usa o {@code valor} com o separador de milhar (026, ADR-027)
	 * @param apoio número ou texto menor que acompanha este, embaixo dele ("+ R$ 24.200 em atraso" sob o a
	 *        receber); nulo quando não tem
	 */
	record Numero(long valor, String rotulo, Severidade severidade, String link, String valorFormatado,
			Numero apoio) {

		/** Número inteiro, o caso comum. */
		public Numero(long valor, String rotulo, Severidade severidade, String link) {
			this(valor, rotulo, severidade, link, null, null);
		}

		/** Número com o valor já escrito, sem apoio (026). */
		public Numero(long valor, String rotulo, Severidade severidade, String link, String valorFormatado) {
			this(valor, rotulo, severidade, link, valorFormatado, null);
		}

	}

	/**
	 * Uma linha de texto de um bloco: "Licença de fretamento — ônibus 1011" · "vencido há 6 dias".
	 * @param percentual de 0 a 100, desenhado como uma barra embaixo da linha (ex.: o trajeto feito, 025);
	 *        nulo quando a linha não tem barra
	 */
	record Linha(String texto, String complemento, Severidade severidade, Integer percentual) {

		/** Linha sem barra, o caso comum. */
		public Linha(String texto, String complemento, Severidade severidade) {
			this(texto, complemento, severidade, null);
		}

	}

	/**
	 * Um item de "Precisa de você agora".
	 * @param rotulo "Bloqueante · documento"
	 * @param texto a frase do problema
	 * @param acao texto do link ("Ver documentos")
	 * @param rota rota da ação ({@code /onibus/<id>?aba=documentos})
	 * @param desde quando começou (ex.: o dia em que o documento venceu, ou a saída da primeira viagem do
	 *        conflito); ordena os itens da mesma severidade, do mais antigo para o mais novo
	 * @param exige permissões que quem vê o item precisa ter; vazio: toda a gestão
	 * @param destaques trechos do texto que a tela escreve em negrito (nomes, prefixos), na ordem em que
	 *        aparecem; lista vazia quando não há
	 * @param assunto de quem o item fala ({@code veiculo-<id>}, {@code motorista-<id>}); itens com o
	 *        mesmo assunto viram um cartão só. Nulo quando o item não se junta a outros
	 * @param continuacao a frase que o item acrescenta quando se junta a outro do mesmo assunto ("Está
	 *        escalado em 2 viagens: …"); nula usa o {@code texto}
	 * @param resumo frase curta em minúsculas, sem ponto final ("1011 parado por documento", "viagem extra em
	 *        conflito"), escrita pelo módulo: a descrição do cartão "Precisa de atenção" e o título da linha
	 *        das Notificações (031, RN-6). No item juntado, vale o do primeiro
	 */
	record Item(String rotulo, String texto, Severidade severidade, String acao, String rota, LocalDateTime desde,
			Set<Permissao> exige, List<String> destaques, String assunto, String continuacao, String resumo) {

		public Item {
			destaques = destaques == null ? List.of() : List.copyOf(destaques);
		}

		/** Item sem resumo (antes da 031). */
		public Item(String rotulo, String texto, Severidade severidade, String acao, String rota, LocalDateTime desde,
				Set<Permissao> exige, List<String> destaques, String assunto, String continuacao) {
			this(rotulo, texto, severidade, acao, rota, desde, exige, destaques, assunto, continuacao, null);
		}

		/** Item que começou num dia, sem destaques nem assunto, o caso de antes. */
		public Item(String rotulo, String texto, Severidade severidade, String acao, String rota, LocalDate desde,
				Set<Permissao> exige) {
			this(rotulo, texto, severidade, acao, rota, desde == null ? null : desde.atStartOfDay(), exige, List.of(),
					null, null);
		}

		/** Item que começou num dia, com destaques e assunto. */
		public Item(String rotulo, String texto, Severidade severidade, String acao, String rota, LocalDate desde,
				Set<Permissao> exige, List<String> destaques, String assunto) {
			this(rotulo, texto, severidade, acao, rota, desde == null ? null : desde.atStartOfDay(), exige, destaques,
					assunto, null, null);
		}

		/** Item que começou num dia, com destaques, assunto e resumo (031). */
		public Item(String rotulo, String texto, Severidade severidade, String acao, String rota, LocalDate desde,
				Set<Permissao> exige, List<String> destaques, String assunto, String resumo) {
			this(rotulo, texto, severidade, acao, rota, desde == null ? null : desde.atStartOfDay(), exige, destaques,
					assunto, null, resumo);
		}

	}

	/** Cor e ícone na tela; os itens de "Precisa de você" saem nesta ordem. */
	enum Severidade {

		/** Vermelho: impede rodar (documento obrigatório vencido, conflito bloqueante). */
		BLOQUEANTE,
		/** Laranja. */
		CRITICO,
		/** Amarelo. */
		ATENCAO,
		/** Sem cor. */
		NEUTRO,
		/** Verde. */
		POSITIVO,
		/** Azul: em andamento (018a). Fica no fim para não mudar a ordem dos itens. */
		INFORMATIVO

	}

}
