package br.com.movia.fadiga.internal;

import java.util.Map;
import java.util.UUID;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.fadiga.internal.RecebimentoDoFornecedor.EventoRecebido;
import br.com.movia.fadiga.internal.RecebimentoDoFornecedor.Recebido;

/**
 * API do fornecedor de câmera e telemetria (demanda 045, RN-10 a RN-12). Só a chave da integração dá acesso
 * ({@link SegurancaDaIntegracao}); a empresa vem dela, nunca do corpo.
 */
@RestController
@RequestMapping("/api/integracao/fadiga")
class IntegracaoController {

	private final RecebimentoDoFornecedor recebimento;

	IntegracaoController(RecebimentoDoFornecedor recebimento) {
		this.recebimento = recebimento;
	}

	/** 201 com o evento novo; 200 com o já gravado pela mesma referência. */
	@PostMapping("/eventos")
	ResponseEntity<Recebido> receber(@RequestBody EventoRecebido evento) {
		Recebido recebido = recebimento.receber(evento);
		return ResponseEntity.status(recebido.criado() ? HttpStatus.CREATED : HttpStatus.OK).body(recebido);
	}

	@PutMapping("/eventos/{referencia}/videos/{camera}")
	ResponseEntity<Map<String, UUID>> video(@PathVariable String referencia, @PathVariable String camera,
			@RequestHeader(name = HttpHeaders.CONTENT_TYPE, required = false) String tipo, @RequestBody byte[] conteudo) {
		UUID id = recebimento.receberVideo(referencia, camera, tipo, conteudo);
		return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("id", id));
	}

}
