package br.com.movia.documentos.internal;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Tela de Alertas e sino do topo, só para ver (016a): os alertas de documento que o perfil da
 * sessão vê, calculados na hora. Cliente e motorista recebem 403 da configuração de segurança (só a
 * gestão chega a {@code /api/**}).
 */
@RestController
class AlertasController {

	/** Um alerta como a tela mostra. {@code validade} e o prazo "sem data — completar" no Planejamento. */
	record AlertaNaTela(String severidade, String categoria, String texto, String prazo, LocalDate validade,
			String donoTipo, UUID donoId) {
	}

	/** As faixas da empresa vão para os subtítulos do resumo e o quadro "Como funciona". */
	record Alertas(int criticoDias, int atencaoDias, List<AlertaNaTela> alertas) {
	}

	record Total(long total) {
	}

	private final PainelDeAlertas painel;
	private final ServicoDeDocumentos documentos;

	AlertasController(PainelDeAlertas painel, ServicoDeDocumentos documentos) {
		this.painel = painel;
		this.documentos = documentos;
	}

	@GetMapping("/api/alertas")
	Alertas alertas() {
		PainelDeAlertas.Painel p = montar();
		return new Alertas(p.criticoDias(), p.atencaoDias(),
				p.alertas().stream().map(AlertasController::naTela).toList());
	}

	/** O número do sino: todos os alertas que o perfil vê, de todos os grupos. */
	@GetMapping("/api/alertas/total")
	Total total() {
		return new Total(montar().alertas().size());
	}

	private PainelDeAlertas.Painel montar() {
		Perfil perfil = UsuarioLogado.atual().orElseThrow().perfil();
		return painel.montar(perfil, documentos.hoje());
	}

	private static AlertaNaTela naTela(PainelDeAlertas.AlertaDoDono a) {
		ServicoDeDocumentos.Alerta alerta = a.alerta();
		String prazo = alerta.dias() == null ? "sem data — completar" : AlertasNoInicio.textoDaSituacao(alerta.dias());
		return new AlertaNaTela(severidade(a.situacao()), "documento", a.texto(), prazo, alerta.validade(),
				a.donoTipo().codigo(), a.donoId());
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
