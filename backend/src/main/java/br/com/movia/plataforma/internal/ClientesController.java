package br.com.movia.plataforma.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Duration;
import java.util.List;
import java.util.UUID;

import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import br.com.movia.empresas.Pode;
import br.com.movia.plataforma.internal.ServicoDeClientes.AcaoDoLogo;
import br.com.movia.plataforma.internal.ServicoDeClientes.Cliente;

/**
 * Clientes do Movia (demanda 046): só o admin do sistema lista, cadastra e edita; os demais perfis, inclusive o
 * admin da empresa, recebem 403. Inativar e reativar são da demanda 050d; não há exclusão. O id do cliente vem no
 * endereço, mas cada leitura e gravação roda no contexto daquela empresa, com o RLS.
 */
@RestController
@RequestMapping("/api/plataforma/clientes")
@PreAuthorize(Pode.ADMIN_MOVIA)
class ClientesController {

	/**
	 * @param telefone com ou sem pontuação; vazio ou nulo, sem telefone
	 * @param logo na edição: {@code manter} (padrão), {@code trocar} (com a parte {@code arquivo}) ou
	 * {@code remover}. No cadastro, o logo vai se vier a parte {@code arquivo}.
	 * @param versao na edição, a versão lida; o cadastro não manda
	 * @param plano o plano do cliente (050e, RN-8 e RN-12); no cadastro, sem plano vai o principal; na edição, sem
	 * plano o atual fica
	 */
	record PedidoDoCliente(String nome, String sigla, String telefone, String logo, Integer versao, UUID plano) {
	}

	/** Inativar um cliente (050d, RN-4): o motivo é obrigatório, até 200 caracteres. */
	record PedidoDeInativacao(String motivo) {
	}

	private final ServicoDeClientes servico;

	ClientesController(ServicoDeClientes servico) {
		this.servico = servico;
	}

	@GetMapping
	List<Cliente> listar() {
		return servico.listar();
	}

	@GetMapping("/{id}")
	Cliente ler(@PathVariable UUID id) {
		return servico.ler(id);
	}

	@PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@ResponseStatus(HttpStatus.CREATED)
	Cliente cadastrar(@RequestPart("dados") PedidoDoCliente pedido,
			@RequestPart(name = "arquivo", required = false) MultipartFile arquivo) {
		return servico.cadastrar(pedido.nome(), pedido.sigla(), pedido.telefone(), bytes(arquivo), pedido.plano());
	}

	@PostMapping(path = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	Cliente salvar(@PathVariable UUID id, @RequestPart("dados") PedidoDoCliente pedido,
			@RequestPart(name = "arquivo", required = false) MultipartFile arquivo) {
		AcaoDoLogo acao = switch (pedido.logo() == null ? "manter" : pedido.logo()) {
			case "trocar" -> AcaoDoLogo.TROCAR;
			case "remover" -> AcaoDoLogo.REMOVER;
			default -> AcaoDoLogo.MANTER;
		};
		return servico.salvar(id, pedido.nome(), pedido.sigla(), pedido.telefone(), acao, bytes(arquivo),
				pedido.versao() == null ? 0 : pedido.versao(), pedido.plano());
	}

	/** Inativa o cliente (050d). Não há rota de exclusão: o cliente só é inativado (RN-1). */
	@PostMapping("/{id}/inativar")
	Cliente inativar(@PathVariable UUID id, @RequestBody(required = false) PedidoDeInativacao pedido) {
		return servico.inativar(id, pedido == null ? null : pedido.motivo());
	}

	/** Reativa o cliente como estava (050d, RN-8). */
	@PostMapping("/{id}/reativar")
	Cliente reativar(@PathVariable UUID id) {
		return servico.reativar(id);
	}

	/** O logo atual do cliente; o endereço da tela leva o id do logo, então pode ficar em cache. */
	@GetMapping("/{id}/logo")
	ResponseEntity<byte[]> logo(@PathVariable UUID id) {
		ServicoDeClientes.ArquivoDoLogo logo = servico.logo(id);
		return ResponseEntity.ok()
			.contentType(MediaType.parseMediaType(logo.tipo()))
			.cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate())
			.header("X-Content-Type-Options", "nosniff")
			.body(logo.conteudo());
	}

	private static byte[] bytes(MultipartFile arquivo) {
		if (arquivo == null) {
			return null;
		}
		try {
			return arquivo.getBytes();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
