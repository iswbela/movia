package br.com.movia.configuracoes.internal;

import java.time.Duration;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.Pode;
import br.com.movia.configuracoes.internal.ServicoDeConfiguracoes.Configuracoes;
import br.com.movia.configuracoes.internal.ServicoDeConfiguracoes.PaginaDoHistorico;

/**
 * Configurações da empresa da sessão (demanda 035): prazos dos documentos e da preventiva e as regras de jornada dos motoristas (047a). Os dados da empresa
 * (nome, sigla, telefone e logo) saíram daqui na demanda 046 e ficam no cadastro do cliente. Ler, salvar e ver
 * o histórico só para o perfil administrador: o admin da empresa e o admin do sistema (RN-1); os demais perfis
 * recebem 403. O logo sai para toda a gestão da empresa, para o menu. Nenhuma rota recebe id de empresa
 * (RN-11): vale a da sessão.
 */
@RestController
@RequestMapping("/api/configuracoes")
class ConfiguracoesController {

	static final String SO_ADMINISTRADOR = Pode.ADMINISTRAR;

	record PedidoDosPrazos(Integer criticoDias, Integer atencaoDias, int versao) {
	}

	record PedidoDaPreventiva(Integer km, Integer dias, int versao) {
	}

	/**
	 * Minutos (jornadas e horários), percentuais e a hora noturna em segundos (047a, RN-5), e os limites das infrações
	 * em minutos (047c); sem um limite (a tela de antes da 047c), ele fica como está.
	 */
	record PedidoDaJornada(Integer jornadaDiaria, Integer jornadaSemanal, Integer extraUtil, Integer extraDomingo,
			Integer noturnoInicio, Integer noturnoFim, Integer horaNoturna, Integer adicionalNoturno,
			Integer direcaoContinua, Integer pausaDaDirecao, Integer intervaloMinimo, Integer jornadaComIntervalo,
			Integer extraMaxima, int versao) {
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

	@PutMapping("/jornada")
	@PreAuthorize(SO_ADMINISTRADOR)
	Configuracoes salvarJornada(@RequestBody PedidoDaJornada p) {
		return servico.salvarJornada(p.jornadaDiaria(), p.jornadaSemanal(), p.extraUtil(), p.extraDomingo(),
				p.noturnoInicio(), p.noturnoFim(), p.horaNoturna(), p.adicionalNoturno(),
				new ServicoDeConfiguracoes.LimitesPedidos(p.direcaoContinua(), p.pausaDaDirecao(), p.intervaloMinimo(),
						p.jornadaComIntervalo(), p.extraMaxima()),
				p.versao());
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

}
