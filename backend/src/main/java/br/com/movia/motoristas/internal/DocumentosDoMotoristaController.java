package br.com.movia.motoristas.internal;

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

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;

/**
 * Aba Documentos do motorista (demanda 011b). Veem e abrem os arquivos os mesmos perfis que veem
 * motoristas; só o administrador informa e renova. Os três tipos do catálogo padrão (CNH, curso e
 * exame toxicológico) têm a abertura registrada, então o nome do arquivo nunca sai. O motorista é
 * conferido aqui (404 de outra empresa, 409 desativado) antes de chamar o módulo de documentos.
 */
@RestController
@RequestMapping("/api/motoristas/{id}/documentos")
@PreAuthorize(MotoristasController.VEEM)
class DocumentosDoMotoristaController {

	static final String ENTIDADE_DO_HISTORICO = "motorista";

	record Aba(List<DocumentosDosDonos.Linha> linhas, DocumentosDosDonos.SituacaoDocumental situacao) {
	}

	private final ServicoDeMotoristas motoristas;
	private final DocumentosDosDonos documentos;

	DocumentosDoMotoristaController(ServicoDeMotoristas motoristas, DocumentosDosDonos documentos) {
		this.motoristas = motoristas;
		this.documentos = documentos;
	}

	@GetMapping
	Aba listar(@PathVariable UUID id) {
		motoristas.buscar(id);
		return new Aba(documentos.listar(DonoTipo.MOTORISTA, id),
				documentos.situacao(DonoTipo.MOTORISTA, id, documentos.hoje()));
	}

	/**
	 * Informa (sem {@code documentoAtual}) ou renova (com o id do documento atual que a tela
	 * mostrava). {@code validade} em aaaa-mm-dd; o arquivo é opcional. A chave do arquivo nunca vem da
	 * requisição: qualquer outro campo enviado é ignorado.
	 */
	@PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize(MotoristasController.SO_ADMINISTRADOR)
	DocumentosDosDonos.Registrado registrar(@PathVariable UUID id, @RequestParam UUID tipoId,
			@RequestParam(required = false) UUID documentoAtual, @RequestParam(required = false) String validade,
			@RequestParam(required = false) MultipartFile arquivo) {
		Motorista m = motoristas.exigirAtivo(id);
		return documentos.registrar(new DocumentosDosDonos.Registro(DonoTipo.MOTORISTA, id, ENTIDADE_DO_HISTORICO,
				m.getNome(), tipoId, documentoAtual, validade, enviado(arquivo)));
	}

	/** O arquivo sai só depois de conferir a empresa e o perfil; nunca vai para cache (011a, RN-25). */
	@GetMapping("/{documentoId}/arquivo")
	ResponseEntity<byte[]> abrir(@PathVariable UUID id, @PathVariable UUID documentoId) {
		motoristas.buscar(id);
		DocumentosDosDonos.ArquivoAberto a = documentos.abrir(DonoTipo.MOTORISTA, id, documentoId);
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
