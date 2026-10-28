package br.com.movia.documentos.internal;

import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Cartão "Vencimentos" do Início (design Home v2, 031, RN-9): "{vencidos} vencidos" e "{críticos} vencem
 * em até {dias} dias", em que {dias} é o limite da faixa crítica da empresa (hoje 15, {@link
 * FaixasDeSeveridade}). As contagens são as dos grupos "vencido" e "crítico" da tela de Alertas ({@link
 * PainelDeAlertas}, 016a), só com o que o perfil vê (a manutenção não vê motoristas). O cartão leva a
 * {@code /alertas}.
 */
@Component
class AlertasNoInicio implements ContribuicaoDoInicio {

	static final String ALERTAS = "/alertas";

	private final PainelDeAlertas painel;

	AlertasNoInicio(PainelDeAlertas painel) {
		this.painel = painel;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		PainelDeAlertas.Painel p = painel.montar(pedido.acesso(), pedido.hoje());
		long vencidos = p.contar(SituacaoDoDocumento.VENCIDO);
		long criticos = p.contar(SituacaoDoDocumento.CRITICO);
		String vencem = (criticos == 1 ? "vence" : "vencem") + " em até " + p.criticoDias()
				+ (p.criticoDias() == 1 ? " dia" : " dias");
		Bloco bloco = new Bloco(LugaresDoInicio.VENCIMENTOS, LugaresDoInicio.BLOCO_VENCIMENTOS, null,
				new Numero(vencidos, vencidos == 1 ? "vencido" : "vencidos", Severidade.NEUTRO, ALERTAS),
				List.of(new Numero(criticos, vencem, Severidade.CRITICO, null)), List.of(), LugaresDoInicio.GESTAO);
		return new Contribuicao(List.of(bloco), List.of());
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

}
