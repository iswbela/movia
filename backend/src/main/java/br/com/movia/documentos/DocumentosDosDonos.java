package br.com.movia.documentos;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Documentos de um dono e a situação documental dele (demanda 011a). Quem conhece o dono confere
 * antes que ele existe na empresa (senão, 404) e se pode ser alterado (ex.: ônibus desativado, 409).
 * Roda na empresa do contexto; o isolamento vem do banco (RLS).
 */
public interface DocumentosDosDonos {

	/** Hoje no fuso America/Sao_Paulo, pelo relógio do sistema. */
	LocalDate hoje();

	/** Uma linha por tipo ativo do dono, na ordem do catálogo, com o documento atual (se houver). */
	List<Linha> listar(DonoTipo donoTipo, UUID donoId);

	/**
	 * Uma linha por tipo ativo de cada dono, como {@link #listar}, de vários donos numa consulta (lista
	 * de ônibus, 037a). Dono sem nenhum documento recebe as linhas sem data.
	 */
	Map<UUID, List<Linha>> listarDeVarios(DonoTipo donoTipo, Collection<UUID> donos);

	/** As faixas de severidade da empresa (011a, RN-5): o "30" de "Vence em até 30 dias" (037a). */
	FaixasDaEmpresa faixas();

	/** Situação documental de vários donos numa data (lista de ônibus, escala). */
	Map<UUID, SituacaoDocumental> situacoes(DonoTipo donoTipo, Collection<UUID> donos, LocalDate data);

	default SituacaoDocumental situacao(DonoTipo donoTipo, UUID donoId, LocalDate data) {
		return situacoes(donoTipo, List.of(donoId), data).get(donoId);
	}

	/**
	 * Informa (primeiro documento do tipo) ou renova (substitui o atual) e grava no histórico do dono,
	 * tudo na mesma transação. O arquivo, se houver, vai antes para o storage; se algo falhar, nada
	 * muda no banco. Recusa com 422 (validade ou arquivo), 404 (tipo) ou 409 (outra pessoa mudou).
	 */
	Registrado registrar(Registro registro);

	/** Conteúdo do arquivo do documento; nos tipos protegidos, grava a leitura antes (ADR-020). */
	ArquivoAberto abrir(DonoTipo donoTipo, UUID donoId, UUID documentoId);

	/** Passo Documentos do painel de um dono novo (011c): os tipos ativos, todos sem documento. */
	List<Linha> modelo(DonoTipo donoTipo);

	/**
	 * Aplica o passo Documentos do painel Novo / Editar (011c) na transação de quem chama, para o
	 * cadastro do dono e os documentos serem gravados juntos (tudo ou nada). Linha sem documento e
	 * com validade: informa. Linha com documento e validade diferente: corrige (o mesmo documento,
	 * sem renovação). Arquivo novo: anexa ou substitui, guardando o anterior. Os arquivos vão para o
	 * storage antes de o banco mudar; se algo falhar, a transação inteira é desfeita.
	 *
	 * @return quantas linhas entram no histórico do dono
	 * @throws DocumentoAlteradoPorOutraPessoa se algum documento mudou depois que o painel abriu
	 */
	int aplicarNoCadastro(DonoTipo donoTipo, UUID donoId, String entidadeDoHistorico, List<LinhaDoCadastro> linhas);

	/**
	 * @param entidadeDoHistorico nome da entidade do dono no histórico (ex.: {@code "onibus"})
	 * @param documentoAtual id do documento atual que a tela mostrava, ou nulo se não havia
	 * @param nomeDoDono como o dono aparece nas mensagens (ex.: "1019")
	 */
	record Registro(DonoTipo donoTipo, UUID donoId, String entidadeDoHistorico, String nomeDoDono, UUID tipoId,
			UUID documentoAtual, String validade, ArquivoEnviado arquivo) {
	}

	/**
	 * Uma linha do passo Documentos, como a tela mostrava ({@code documentoAtual} e {@code versao},
	 * nulos se não havia documento) e o que foi digitado.
	 * @param validade aaaa-mm-dd; vazia só em linha sem documento
	 */
	record LinhaDoCadastro(UUID tipoId, UUID documentoAtual, Integer versao, String validade, ArquivoEnviado arquivo) {
	}

	/** Um documento do dono mudou (outra pessoa informou, renovou ou corrigiu) depois que o painel abriu. */
	final class DocumentoAlteradoPorOutraPessoa extends RuntimeException {

		public DocumentoAlteradoPorOutraPessoa() {
			super("Documento alterado por outra pessoa.");
		}

	}

	/** Arquivo enviado pela tela; o tipo real é conferido pelo conteúdo. */
	record ArquivoEnviado(String nome, byte[] conteudo) {
	}

	record Registrado(Linha linha, boolean renovacao, SituacaoDocumental situacao) {
	}

	record ArquivoAberto(String nome, String tipoDeConteudo, byte[] conteudo) {
	}

	/**
	 * @param arquivoNome nome original, só para tipos sem abertura registrada (o protegido não mostra)
	 * @param diasParaVencer validade − data; nulo sem documento
	 * @param versao do documento atual, para o painel saber se outra pessoa o mudou (011c); nulo sem documento
	 */
	record Linha(UUID tipoId, String tipo, boolean obrigatorio, boolean aberturaRegistrada, UUID documentoId,
			LocalDate validade, SituacaoDoDocumento situacao, Long diasParaVencer, boolean temArquivo,
			String arquivoNome, Integer versao) {
	}

	/**
	 * @param indisponivel algum documento obrigatório vencido (ônibus "Parado (documento)")
	 * @param vencidos obrigatórios vencidos, do mais antigo para o mais novo
	 * @param semData obrigatórios sem documento, na ordem do catálogo
	 */
	record SituacaoDocumental(boolean indisponivel, List<Vencido> vencidos, List<String> semData) {

		public static final SituacaoDocumental VAZIA = new SituacaoDocumental(false, List.of(), List.of());

	}

	/**
	 * @param aberturaRegistrada o tipo é protegido (ex.: exame toxicológico, ADR-024): fora do sistema, o nome
	 *        do tipo não aparece (020, RN-6)
	 */
	record Vencido(String tipo, LocalDate validade, boolean aberturaRegistrada) {

		/** Tipo sem abertura registrada, o caso comum. */
		public Vencido(String tipo, LocalDate validade) {
			this(tipo, validade, false);
		}

	}

	/** Dias até a validade em que o documento fica crítico e em atenção. */
	record FaixasDaEmpresa(int criticoDias, int atencaoDias) {
	}

}
