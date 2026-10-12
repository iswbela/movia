package br.com.movia.configuracoes.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Duration;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import br.com.movia.configuracoes.internal.ServicoDeConfiguracoes.AcaoDoLogo;
import br.com.movia.configuracoes.internal.ServicoDeConfiguracoes.Configuracoes;
import br.com.movia.configuracoes.internal.ServicoDeConfiguracoes.PaginaDoHistorico;

/**
 * Configurações da empresa da sessão (demanda 035). Ler, salvar e ver o histórico só para o perfil
 * administrador: o admin da empresa e o admin do sistema (RN-1); os demais perfis recebem 403. O logo sai
 * para toda a gestão da empresa, para o menu. Nenhuma rota recebe id de empresa (RN-11): vale a da sessão.
 */
@RestController
@RequestMapping("/api/configuracoes")
class ConfiguracoesController {

	static final String SO_ADMINISTRADOR = "hasRole('ADMINISTRADOR')";

	/**
	 * @param telefone com ou sem pontuação; vazio ou nulo, sem telefone
	 * @param logo {@code manter} (padrão), {@code trocar} (com a parte {@code arquivo}) ou {@code remover}
	 */
	record PedidoDaEmpresa(String nome, String telefone, String logo, int versao) {
	}

	record PedidoDosPrazos(Integer criticoDias, Integer atencaoDias, int versao) {
	}

	record PedidoDaPreventiva(Integer km, Integer dias, int versao) {
	}

	private final ServicoDeConfiguracoes servico;

	ConfiguracoesController(ServicoDeConfiguracoes servico) {
		this.servico = servico;
	}

	@GetMapping
	@PreAuthorize(SO_ADMINISTRADOR)
	Configuracoes ler() {
		return servico.ler();
	}

	@PostMapping(path = "/empresa", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize(SO_ADMINISTRADOR)
	Configuracoes salvarEmpresa(@RequestPart("dados") PedidoDaEmpresa pedido,
			@RequestPart(name = "arquivo", required = false) MultipartFile arquivo) {
		AcaoDoLogo acao = switch (pedido.logo() == null ? "manter" : pedido.logo()) {
			case "trocar" -> AcaoDoLogo.TROCAR;
			case "remover" -> AcaoDoLogo.REMOVER;
			default -> AcaoDoLogo.MANTER;
		};
		return servico.salvarEmpresa(pedido.nome(), pedido.telefone(), acao, bytes(arquivo), pedido.versao());
	}

	@PutMapping("/prazos")
	@PreAuthorize(SO_ADMINISTRADOR)
	Configuracoes salvarPrazos(@RequestBody PedidoDosPrazos pedido) {
		return servico.salvarPrazos(pedido.criticoDias(), pedido.atencaoDias(), pedido.versao());
	}

	@PutMapping("/preventiva")
	@PreAuthorize(SO_ADMINISTRADOR)
	Configuracoes salvarPreventiva(@RequestBody PedidoDaPreventiva pedido) {
		return servico.salvarPreventiva(pedido.km(), pedido.dias(), pedido.versao());
	}

	@GetMapping("/historico")
	@PreAuthorize(SO_ADMINISTRADOR)
	PaginaDoHistorico historico(@RequestParam(defaultValue = "0") int pagina) {
		return servico.historico(Math.max(pagina, 0));
	}

	/**
	 * O logo atual, para o menu de toda a gestão da empresa (RN-6). Só sai pela API, da empresa da sessão, com
	 * cache privado e sem adivinhar o tipo; o endereço da tela leva o id do logo, então pode ficar em cache.
	 */
	@GetMapping("/logo")
	ResponseEntity<byte[]> logo() {
		ServicoDeConfiguracoes.ArquivoDoLogo logo = servico.logo();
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
