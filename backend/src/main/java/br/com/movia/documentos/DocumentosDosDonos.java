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

	/**
	 * @param entidadeDoHistorico nome da entidade do dono no histórico (ex.: {@code "onibus"})
	 * @param documentoAtual id do documento atual que a tela mostrava, ou nulo se não havia
	 * @param nomeDoDono como o dono aparece nas mensagens (ex.: "1019")
	 */
	record Registro(DonoTipo donoTipo, UUID donoId, String entidadeDoHistorico, String nomeDoDono, UUID tipoId,
			UUID documentoAtual, String validade, ArquivoEnviado arquivo) {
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
	 */
	record Linha(UUID tipoId, String tipo, boolean obrigatorio, boolean aberturaRegistrada, UUID documentoId,
			LocalDate validade, SituacaoDoDocumento situacao, Long diasParaVencer, boolean temArquivo,
			String arquivoNome) {
	}

	/**
	 * @param indisponivel algum documento obrigatório vencido (ônibus "Parado (documento)")
	 * @param vencidos obrigatórios vencidos, do mais antigo para o mais novo
	 * @param semData obrigatórios sem documento, na ordem do catálogo
	 */
	record SituacaoDocumental(boolean indisponivel, List<Vencido> vencidos, List<String> semData) {

		public static final SituacaoDocumental VAZIA = new SituacaoDocumental(false, List.of(), List.of());

	}

	record Vencido(String tipo, LocalDate validade) {
	}

}
