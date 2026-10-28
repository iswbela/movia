package br.com.movia.documentos.internal;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.Pode;
import br.com.movia.documentos.AcompanhamentoDosPrazos;
import br.com.movia.documentos.AcompanhamentoDosPrazos.Acompanhamento;
import br.com.movia.documentos.FonteDeAlertas;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Tela de Alertas e sino do topo, só para ver (016a e 017a): os alertas de documento e das outras
 * fontes (as preventivas) que o perfil da sessão vê, calculados na hora, num pedido só. Cliente e motorista
 * recebem 403 da configuração de segurança (só a gestão chega a {@code /api/**}).
 *
 * <p>017b, RN-12: cada linha de documento ou de preventiva com pendência de prazo aberta leva o chip do
 * estado ({@code acompanhamento}); os números não mudam.
 */
@RestController
@PreAuthorize(Pode.ACESSAR_ALERTAS)
class AlertasController {

	/**
	 * Um alerta como a tela mostra. {@code validade} e o prazo "sem data — completar" no Planejamento.
	 * @param validade a data embaixo do prazo (no documento, a validade; na preventiva, o próximo)
	 * @param complemento o texto embaixo do prazo quando não há data ("por km"); nulo no documento
	 * @param detalhe o que é próprio da categoria (na preventiva, o item do plano com a OS aberta)
	 * @param acompanhamento a pendência de prazo aberta da linha (017b, RN-12); nulo sem pendência
	 */
	record AlertaNaTela(String severidade, String categoria, String texto, String prazo, LocalDate validade,
			String complemento, String donoTipo, UUID donoId, Object detalhe, Acompanhamento acompanhamento) {
	}

	/** As faixas da empresa vão para os subtítulos do resumo e o quadro "Como funciona". */
	record Alertas(int criticoDias, int atencaoDias, List<AlertaNaTela> alertas) {
	}

	record Total(long total) {
	}

	/**
	 * O que a linha de documento leva para "Anexar" abrir o modal da 011a sem ler a aba do dono (033a,
	 * RN-8 e RN-14).
	 * @param documentoId o documento atual; nulo no "sem data — completar" (modo "Informar documento")
	 * @param dono como o dono aparece no texto ("ônibus 1003", "Rogério Campos")
	 */
	record DocumentoDoAlerta(UUID tipoId, UUID documentoId, String tipo, boolean obrigatorio, String dono) {
	}

	private final PainelDeAlertas painel;
	private final ServicoDeDocumentos documentos;
	private final List<AcompanhamentoDosPrazos> acompanhamentos;

	AlertasController(PainelDeAlertas painel, ServicoDeDocumentos documentos,
			List<AcompanhamentoDosPrazos> acompanhamentos) {
		this.painel = painel;
		this.documentos = documentos;
		this.acompanhamentos = acompanhamentos;
	}

	@GetMapping("/api/alertas")
	Alertas alertas() {
		PainelDeAlertas.Painel p = montar();
		Acesso acesso = UsuarioLogado.atual().orElseThrow().acesso();
		Map<UUID, Acompanhamento> abertos = new HashMap<>();
		acompanhamentos.forEach(a -> abertos.putAll(a.abertos(acesso)));
		List<String> comPrazo = painel.fontes().stream().filter(FonteDeAlertas::geraPrazo).map(FonteDeAlertas::categoria)
			.toList();
		List<AlertaNaTela> naTela = new ArrayList<>();
		// Em cada grupo, os documentos primeiro e depois as outras fontes (017a, RN-6).
		for (SituacaoDoDocumento grupo : PainelDeAlertas.ORDEM) {
			p.alertas().stream().filter(a -> a.situacao() == grupo)
				.map(a -> naTela(a, a.alerta().documentoId() == null ? null : abertos.get(a.alerta().documentoId())))
				.forEach(naTela::add);
			p.outros().stream().filter(a -> a.alerta().grupo() == grupo)
				.map(a -> naTela(a, comPrazo.contains(a.categoria()) && a.alerta().fonte() != null
						? abertos.get(a.alerta().fonte()) : null))
				.forEach(naTela::add);
		}
		return new Alertas(p.criticoDias(), p.atencaoDias(), List.copyOf(naTela));
	}

	/** O número do sino: todos os alertas que o perfil vê, de todos os grupos. */
	@GetMapping("/api/alertas/total")
	Total total() {
		return new Total(montar().total());
	}

	private PainelDeAlertas.Painel montar() {
		return painel.montar(UsuarioLogado.atual().orElseThrow().acesso(), documentos.hoje());
	}

	private static AlertaNaTela naTela(PainelDeAlertas.AlertaDoDono a, Acompanhamento acompanhamento) {
		ServicoDeDocumentos.Alerta alerta = a.alerta();
		String prazo = alerta.dias() == null ? "sem data — completar" : prazoNaTela(alerta.dias());
		return new AlertaNaTela(severidade(a.situacao()), "documento", a.texto(), prazo, alerta.validade(), null,
				a.donoTipo().codigo(), a.donoId(), new DocumentoDoAlerta(alerta.tipoId(), alerta.documentoId(),
						alerta.tipo(), alerta.obrigatorio(), a.dono()), acompanhamento);
	}

	/**
	 * O prazo do documento com os textos curtos do design, só na tela de Alertas (033a, RN-7): "venceu
	 * ontem", "venceu há 6 dias", "vence hoje", "1 dia", "9 dias". A aba Documentos e o Início continuam
	 * com os da 011a ({@link AlertasNoInicio#textoDaSituacao(long)}).
	 */
	static String prazoNaTela(long dias) {
		if (dias == -1) {
			return "venceu ontem";
		}
		if (dias < 0) {
			return "venceu há " + -dias + " dias";
		}
		if (dias == 0) {
			return "vence hoje";
		}
		return dias + (dias == 1 ? " dia" : " dias");
	}

	private static AlertaNaTela naTela(PainelDeAlertas.AlertaDeFonte a, Acompanhamento acompanhamento) {
		FonteDeAlertas.Alerta alerta = a.alerta();
		return new AlertaNaTela(severidade(alerta.grupo()), a.categoria(), alerta.texto(), alerta.prazo(), alerta.data(),
				alerta.complemento(), alerta.donoTipo().codigo(), alerta.donoId(), alerta.detalhe(), acompanhamento);
	}

	static String severidade(SituacaoDoDocumento s) {
		return switch (s) {
			case VENCIDO -> "vencido";
			case CRITICO -> "critico";
			case ATENCAO -> "atencao";
			default -> "planejamento";
		};
	}

}
