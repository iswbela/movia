package br.com.movia.frota.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import br.com.movia.empresas.Pode;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;

/**
 * Aba Documentos do ônibus (demanda 011a). Todos os perfis da gestão veem e abrem os arquivos; só o
 * administrador informa e renova. O ônibus é conferido aqui (404 de outra empresa, 409 desativado)
 * antes de chamar o módulo de documentos.
 */
@RestController
@RequestMapping("/api/onibus/{id}/documentos")
@PreAuthorize(Pode.ACESSAR_ONIBUS)
class DocumentosDoOnibusController {

	static final String ENTIDADE_DO_HISTORICO = "onibus";

	record Aba(List<DocumentosDosDonos.Linha> linhas, DocumentosDosDonos.SituacaoDocumental situacao) {
	}

	private final ServicoDeOnibus onibus;
	private final DocumentosDosDonos documentos;

	DocumentosDoOnibusController(ServicoDeOnibus onibus, DocumentosDosDonos documentos) {
		this.onibus = onibus;
		this.documentos = documentos;
	}

	@GetMapping
	Aba listar(@PathVariable UUID id) {
		onibus.buscar(id);
		return new Aba(documentos.listar(DonoTipo.VEICULO, id),
				documentos.situacao(DonoTipo.VEICULO, id, documentos.hoje()));
	}

	/**
	 * Informa (sem {@code documentoAtual}) ou renova (com o id do documento atual que a tela
	 * mostrava). {@code validade} em aaaa-mm-dd; o arquivo é opcional. A chave do arquivo nunca vem da
	 * requisição: qualquer outro campo enviado é ignorado.
	 */
	@PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize(OnibusController.SO_ADMINISTRADOR)
	DocumentosDosDonos.Registrado registrar(@PathVariable UUID id, @RequestParam UUID tipoId,
			@RequestParam(required = false) UUID documentoAtual, @RequestParam(required = false) String validade,
			@RequestParam(required = false) MultipartFile arquivo) {
		Veiculo v = onibus.exigirNaFrota(id);
		return documentos.registrar(new DocumentosDosDonos.Registro(DonoTipo.VEICULO, id, ENTIDADE_DO_HISTORICO,
				v.getPrefixo(), tipoId, documentoAtual, validade, enviado(arquivo)));
	}

	/** O arquivo sai só depois de conferir a empresa e o perfil; nunca vai para cache (RN-25). */
	@GetMapping("/{documentoId}/arquivo")
	ResponseEntity<byte[]> abrir(@PathVariable UUID id, @PathVariable UUID documentoId) {
		onibus.buscar(id);
		DocumentosDosDonos.ArquivoAberto a = documentos.abrir(DonoTipo.VEICULO, id, documentoId);
		return ResponseEntity.ok()
			.contentType(MediaType.parseMediaType(a.tipoDeConteudo()))
			.cacheControl(CacheControl.noStore())
			.header("X-Content-Type-Options", "nosniff")
			.header(HttpHeaders.CONTENT_DISPOSITION,
					ContentDisposition.inline().filename(a.nome(), StandardCharsets.UTF_8).build().toString())
			.body(a.conteudo());
	}

	private static DocumentosDosDonos.ArquivoEnviado enviado(MultipartFile arquivo) {
		if (arquivo == null || arquivo.isEmpty()) {
			return null;
		}
		try {
			return new DocumentosDosDonos.ArquivoEnviado(arquivo.getOriginalFilename(), arquivo.getBytes());
		}
		catch (IOException erro) {
			throw new UncheckedIOException(erro);
		}
	}

}
