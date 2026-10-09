package br.com.movia.documentos.internal;

import java.util.Comparator;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Bloco "Alertas" do Início (019a, RN-5): quantos documentos dos donos ativos estão vencidos,
 * críticos e em atenção, e os 3 mais urgentes (vencidos do mais antigo para o mais novo, depois os
 * de menos dias para vencer). Só conta os donos que o perfil vê (a manutenção não vê motoristas).
 * A contagem é a da tela de Alertas ({@link PainelDeAlertas}), e cada número leva ao grupo dela
 * (016a).
 */
@Component
class AlertasNoInicio implements ContribuicaoDoInicio {

	static final int MAIS_URGENTES = 3;

	private final PainelDeAlertas painel;

	AlertasNoInicio(PainelDeAlertas painel) {
		this.painel = painel;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		PainelDeAlertas.Painel p = painel.montar(pedido.perfil(), pedido.hoje());
		long vencidos = p.contar(SituacaoDoDocumento.VENCIDO);
		long criticos = p.contar(SituacaoDoDocumento.CRITICO);
		long atencao = p.contar(SituacaoDoDocumento.ATENCAO);
		List<Numero> detalhes = List.of(
				new Numero(vencidos, vencidos == 1 ? "vencido" : "vencidos", Severidade.BLOQUEANTE,
						"/alertas?severidade=vencido"),
				new Numero(criticos, criticos == 1 ? "crítico" : "críticos", Severidade.CRITICO,
						"/alertas?severidade=critico"),
				new Numero(atencao, "atenção", Severidade.ATENCAO, "/alertas?severidade=atencao"));
		List<Linha> urgentes = p.alertas()
			.stream()
			.filter(a -> a.alerta().dias() != null)
			.sorted(Comparator.comparingLong((PainelDeAlertas.AlertaDoDono a) -> a.alerta().dias())
				.thenComparing(PainelDeAlertas.AlertaDoDono::texto))
			.limit(MAIS_URGENTES)
			.map(a -> new Linha(a.texto(), textoDaSituacao(a.alerta().dias()), severidade(a.situacao())))
			.toList();
		return new Contribuicao(List.of(new Bloco(LugaresDoInicio.ALERTAS_E_OCORRENCIAS, LugaresDoInicio.BLOCO_ALERTAS,
				null, null, detalhes, urgentes, LugaresDoInicio.GESTAO)), List.of());
	}

	/** Os mesmos textos da aba Documentos (011a, RN-8). */
	static String textoDaSituacao(long dias) {
		if (dias < 0) {
			return "vencido há " + -dias + (dias == -1 ? " dia" : " dias");
		}
		if (dias == 0) {
			return "vence hoje";
		}
		return dias == 1 ? "vence amanhã" : "vence em " + dias + " dias";
	}

	private static Severidade severidade(SituacaoDoDocumento s) {
		return switch (s) {
			case VENCIDO -> Severidade.BLOQUEANTE;
			case CRITICO -> Severidade.CRITICO;
			default -> Severidade.ATENCAO;
		};
	}

}
