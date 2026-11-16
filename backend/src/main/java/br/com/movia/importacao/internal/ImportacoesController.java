package br.com.movia.importacao.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.UUID;

import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Rotas da importação de planilha (demanda 012), para cada tipo ({@code onibus}; na 012b,
 * {@code motoristas}). O arquivo vai em cada chamada, na parte {@code arquivo}, e não é guardado. A
 * ligação das colunas vai na parte {@code ligacao} (JSON). Quem não pode importar recebe 403 em
 * todas as rotas (RN-2).
 */
@RestController
@RequestMapping("/api/importacoes/{oQue}")
class ImportacoesController {

	private final ServicoDeImportacao servico;

	ImportacoesController(ServicoDeImportacao servico) {
		this.servico = servico;
	}

	/** Passo 1: lê a planilha e devolve as colunas, os exemplos e as sugestões (e as abas do .xlsx). */
	@PostMapping(path = "/leitura", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ServicoDeImportacao.Leitura ler(@PathVariable String oQue, @RequestPart(name = "arquivo", required = false) MultipartFile arquivo,
			@RequestParam(name = "aba", required = false) String aba) {
		servico.importador(oQue);
		return servico.ler(oQue, nome(arquivo), conteudo(arquivo), aba);
	}

	/** Passo 3: confere cada linha contra o cadastro atual, sem gravar nada. */
	@PostMapping(path = "/conferencia", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ServicoDeImportacao.ResultadoDaConferencia conferir(@PathVariable String oQue,
			@RequestPart(name = "arquivo", required = false) MultipartFile arquivo,
			@RequestPart(name = "ligacao", required = false) ServicoDeImportacao.Ligacao ligacao) {
		servico.importador(oQue);
		return servico.conferir(oQue, nome(arquivo), conteudo(arquivo), ligacao);
	}

	/**
	 * Importa os novos válidos. Qualquer outra parte enviada (ex.: uma lista de linhas "válidas") é
	 * ignorada: só vale a conferência do servidor (CA-19). 409 se ela mudou desde a tela.
	 */
	@PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDeImportacao.Importada importar(@PathVariable String oQue,
			@RequestPart(name = "arquivo", required = false) MultipartFile arquivo,
			@RequestPart(name = "ligacao", required = false) ServicoDeImportacao.Ligacao ligacao) {
		servico.importador(oQue);
		return servico.importar(oQue, nome(arquivo), conteudo(arquivo), ligacao);
	}

	/** O modelo da planilha para baixar (060a): {@code modelo-onibus.xlsx}. */
	@GetMapping("/modelo")
	ResponseEntity<byte[]> modelo(@PathVariable String oQue) {
		ServicoDeImportacao.Modelo modelo = servico.modelo(oQue);
		return ResponseEntity.ok()
			.contentType(MediaType.parseMediaType(ModeloDaPlanilha.TIPO))
			.header(HttpHeaders.CONTENT_DISPOSITION,
					ContentDisposition.attachment().filename(modelo.nome()).build().toString())
			.header(HttpHeaders.CACHE_CONTROL, "no-store")
			.body(modelo.conteudo());
	}

	/** "Últimas importações": as 5 mais recentes da empresa. */
	@GetMapping
	List<RegistroDasImportacoes.Resumo> ultimas(@PathVariable String oQue) {
		return servico.ultimas(oQue);
	}

	@GetMapping("/{id}")
	RegistroDasImportacoes.Detalhe detalhe(@PathVariable String oQue, @PathVariable UUID id) {
		return servico.detalhe(oQue, id);
	}

	private static String nome(MultipartFile arquivo) {
		if (arquivo == null) {
			throw new LeitorDePlanilha.PlanilhaRecusada(LeitorDePlanilha.FORMATO_NAO_ACEITO);
		}
		return arquivo.getOriginalFilename();
	}

	private static byte[] conteudo(MultipartFile arquivo) {
		try {
			return arquivo.getBytes();
		}
		catch (IOException erro) {
			throw new UncheckedIOException(erro);
		}
	}

}
