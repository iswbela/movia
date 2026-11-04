package br.com.movia.importacao;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import br.com.movia.empresas.Acesso;

/**
 * O que um módulo implementa para receber uma planilha (demanda 012: os ônibus; 012b: os motoristas).
 * O módulo {@code importacao} lê o arquivo, liga as colunas, chama {@link #conferir} e, ao importar,
 * confere de novo e chama {@link Conferencia#gravacao()} na mesma transação, com a empresa da sessão
 * (RLS). Tudo roda na empresa do contexto.
 */
public interface ImportadorDePlanilha {

	/** Chave das rotas e do registro, ex.: {@code onibus}. */
	String oQue();

	/** Quem pode ler, conferir, importar e consultar as importações; os outros recebem 403. */
	boolean podeImportar(Acesso acesso);

	/** Textos que mudam com o que se importa. */
	Textos textos();

	/** Os campos do sistema que podem receber uma coluna, na ordem da tela (com os da empresa, ex.: documentos). */
	List<Campo> campos();

	/** Valores para as linhas sem a informação (RN-11), com o valor inicial de cada um. */
	List<Padrao> padroes();

	/**
	 * Confere as linhas contra o cadastro atual da empresa, sem gravar nada.
	 * @param linhas só as linhas com algum valor, na ordem da planilha; cada uma só com os campos ligados
	 * @param padroes o valor escolhido para cada {@link Padrao}, já conferido
	 */
	Conferencia conferir(List<LinhaLigada> linhas, Map<String, String> padroes);

	/**
	 * Como um valor da planilha aparece entre os exemplos do passo 2, antes de sair da API. Por padrão,
	 * como está; os motoristas mascaram os números longos (012b, RN-6).
	 */
	default String amostra(String texto) {
		return texto;
	}

	/**
	 * Como preencher o campo, na aba "Instruções" do modelo da planilha (060a), com um exemplo fictício que a
	 * conferência aceita (RN-5). Por padrão, sem explicação nem exemplo.
	 */
	default Preenchimento preenchimento(Campo campo) {
		return Preenchimento.NENHUM;
	}

	/** Nome do modelo da planilha (060a, RN-7), ex.: {@code modelo-onibus.xlsx}. */
	default String nomeDoModelo() {
		return "modelo-" + oQue() + ".xlsx";
	}

	/**
	 * Se o registro da importação guarda a identificação das linhas com erro (ex.: prefixo e placa). Os
	 * motoristas guardam só o nº da linha e as mensagens (012b, RN-12).
	 */
	default boolean registraIdentificacaoDosErros() {
		return true;
	}

	/**
	 * Os cadastrados como aparecem no detalhe de uma importação já feita, na empresa da sessão. Por
	 * padrão, o rótulo gravado; os motoristas gravam só o id e leem o nome do cadastro (012b, RN-12).
	 */
	default List<Cadastrado> noDetalhe(List<Cadastrado> cadastrados) {
		return cadastrados;
	}

	/**
	 * @param semLinhas a planilha sem nenhuma linha de dados, ex.: "A planilha não tem nenhuma linha de ônibus."
	 * @param grandeDemais a planilha acima de 5 MB, ex.: "A planilha passa de 5 MB. Apague as colunas que não
	 *        são da frota ou envie um CSV."
	 * @param nenhumNovo importar sem nenhum novo, ex.: "Nenhum ônibus novo para importar."
	 * @param mudou o cadastro mudou entre a conferência e o importar (409), ex.: "A frota mudou desde a
	 *        conferência. Confira de novo antes de importar."
	 * @param identificacao os títulos das colunas que identificam a linha na conferência, ex.: Prefixo e Placa
	 */
	record Textos(String semLinhas, String grandeDemais, String nenhumNovo, String mudou,
			List<String> identificacao) {
	}

	/**
	 * @param chave como a ligação se refere ao campo, ex.: {@code placa} ou {@code validade:<tipoId>}
	 * @param titulos títulos de coluna que sugerem este campo, já sem acento, em minúsculas
	 */
	record Campo(String chave, String rotulo, String grupo, boolean obrigatorio, List<String> titulos) {
	}

	/**
	 * @param comoPreencher ex.: "Ano de fabricação, com 4 dígitos."
	 * @param exemplo um valor fictício aceito pela conferência, ex.: {@code 2019}
	 */
	record Preenchimento(String comoPreencher, String exemplo) {

		public static final Preenchimento NENHUM = new Preenchimento("", "");

	}

	/** @param valor o valor inicial, um dos valores de {@code opcoes} */
	record Padrao(String campo, String rotulo, List<Opcao> opcoes, String valor) {
	}

	record Opcao(String valor, String rotulo) {
	}

	/**
	 * @param numero o número da linha na planilha (o que o usuário vê no Excel)
	 * @param valores a célula de cada campo ligado (vazia quando a planilha não tem valor)
	 */
	record LinhaLigada(int numero, Map<String, Celula> valores) {

		public Celula valor(String campo) {
			return valores.getOrDefault(campo, Celula.VAZIA);
		}

		public boolean ligado(String campo) {
			return valores.containsKey(campo);
		}

	}

	enum Situacao {
		NOVO, JA_CADASTRADO, COM_ERRO
	}

	/**
	 * @param identificacao os valores das colunas de identificação, como estavam na planilha
	 * @param mensagens "O que acontece": os erros, as diferenças ou os avisos do novo, sem dado sensível
	 * @param marcas avisos contados no resumo, ex.: {@code sem_data} e {@code parado}
	 */
	record LinhaConferida(int linha, List<String> identificacao, Situacao situacao, List<String> mensagens,
			Set<String> marcas) {
	}

	/** @param gravacao grava os novos na transação de quem chama e devolve o que foi cadastrado */
	record Conferencia(List<LinhaConferida> linhas, Gravacao gravacao) {
	}

	@FunctionalInterface
	interface Gravacao {

		/** @param planilha o nome do arquivo, para o histórico de cada cadastro */
		List<Cadastrado> gravar(String planilha);

	}

	/** @param rotulo como o cadastro aparece no registro, ex.: o prefixo; nulo quando só o id é guardado */
	record Cadastrado(UUID id, String rotulo) {
	}

}
