package br.com.movia.inicio;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import br.com.movia.empresas.Perfil;

/**
 * O que um módulo mostra no Início (ADR-027). O módulo implementa esta interface num bean (por
 * exemplo, {@code FrotaNoInicio}) e o {@code inicio} recebe todas as implementações por injeção.
 *
 * <p>Regras do contrato:
 * <ul>
 * <li>roda na empresa da sessão: o isolamento vem do banco (RLS), como em qualquer consulta;</li>
 * <li>cada bloco tem um dono só: {@code lugar} e {@code chave} vêm de {@link LugaresDoInicio};</li>
 * <li>os perfis de cada bloco e de cada item dizem quem os vê; o {@code inicio} filtra pelo perfil
 * da sessão. Se o conteúdo muda com o perfil (ex.: alertas sem os motoristas para a manutenção),
 * use {@link PedidoDoInicio#perfil()};</li>
 * <li>nada de número inventado: o que o módulo ainda não sabe, ele não devolve. Bloco sem dono
 * aparece "em breve", sem número.</li>
 * </ul>
 */
public interface ContribuicaoDoInicio {

	Contribuicao contribuir(PedidoDoInicio pedido);

	/**
	 * @param perfil perfil da sessão na empresa
	 * @param hoje dia de hoje em {@code America/Sao_Paulo}, pelo relógio do sistema
	 */
	record PedidoDoInicio(Perfil perfil, LocalDate hoje) {
	}

	/** Os blocos dos cartões e os itens de "Precisa de você agora" de um módulo. */
	record Contribuicao(List<Bloco> blocos, List<Item> precisaDeVoce) {

		public static final Contribuicao VAZIA = new Contribuicao(List.of(), List.of());

	}

	/**
	 * Um pedaço de um cartão.
	 * @param lugar chave do lugar ({@link LugaresDoInicio#FROTA_E_MOTORISTAS}, …)
	 * @param chave chave do bloco no lugar ({@link LugaresDoInicio#BLOCO_FROTA}, …)
	 * @param titulo título do design; nulo usa o do catálogo
	 * @param principal número principal ("17 de 18 aptos"); nulo se o bloco não tem
	 * @param detalhes números menores ("1 parado por documento"), na ordem da tela
	 * @param lista linhas de texto (ex.: os 3 alertas mais urgentes)
	 * @param perfis perfis que veem o bloco
	 * @param linhaDoTempo marcas de uma faixa do dia (ex.: as viagens de hoje pela saída prevista); nulo
	 *        quando o bloco não tem faixa, lista vazia quando tem a faixa sem marcas (018a)
	 * @param mapa mini mapa com marcadores (ex.: os veículos em viagem, 025); nulo quando o bloco não tem
	 */
	record Bloco(String lugar, String chave, String titulo, Numero principal, List<Numero> detalhes, List<Linha> lista,
			Set<Perfil> perfis, List<Marca> linhaDoTempo, MiniMapa mapa) {

		/** Bloco sem linha do tempo nem mapa, o caso comum. */
		public Bloco(String lugar, String chave, String titulo, Numero principal, List<Numero> detalhes,
				List<Linha> lista, Set<Perfil> perfis) {
			this(lugar, chave, titulo, principal, detalhes, lista, perfis, null, null);
		}

		/** Bloco com linha do tempo, sem mapa (018a). */
		public Bloco(String lugar, String chave, String titulo, Numero principal, List<Numero> detalhes,
				List<Linha> lista, Set<Perfil> perfis, List<Marca> linhaDoTempo) {
			this(lugar, chave, titulo, principal, detalhes, lista, perfis, linhaDoTempo, null);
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
	 * @param link rota da lista já filtrada (ex.: {@code /cadastros/onibus?situacao=parado}); nulo se
	 *        ainda não existe a lista
	 * @param valorFormatado o valor já escrito como a tela mostra ("R$ 410.535,00", "99,1%", "Só 1 de 5");
	 *        nulo usa o {@code valor} com o separador de milhar (026, ADR-027)
	 */
	record Numero(long valor, String rotulo, Severidade severidade, String link, String valorFormatado) {

		/** Número inteiro, o caso comum. */
		public Numero(long valor, String rotulo, Severidade severidade, String link) {
			this(valor, rotulo, severidade, link, null);
		}

	}

	/** Uma linha de texto de um bloco: "Licença de fretamento — ônibus 1011" · "vencido há 6 dias". */
	record Linha(String texto, String complemento, Severidade severidade) {
	}

	/**
	 * Um item de "Precisa de você agora".
	 * @param rotulo "Bloqueante · documento"
	 * @param texto a frase do problema
	 * @param acao texto do link ("Ver documentos")
	 * @param rota rota da ação ({@code /cadastros/onibus/<id>?aba=documentos})
	 * @param desde quando começou (ex.: a data em que o documento venceu); ordena os itens da mesma
	 *        severidade, do mais antigo para o mais novo
	 * @param perfis perfis que veem o item
	 */
	record Item(String rotulo, String texto, Severidade severidade, String acao, String rota, LocalDate desde,
			Set<Perfil> perfis) {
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
