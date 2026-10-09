package br.com.movia.documentos.internal;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.DonosComDocumentos;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Bloco "Alertas" do Início (019a, RN-5): quantos documentos dos donos ativos estão vencidos,
 * críticos e em atenção, e os 3 mais urgentes (vencidos do mais antigo para o mais novo, depois os
 * de menos dias para vencer). Só conta os donos que o perfil vê (a manutenção não vê motoristas).
 * Sem lista de alertas ainda (016a), os números não são link.
 */
@Component
class AlertasNoInicio implements ContribuicaoDoInicio {

	static final int MAIS_URGENTES = 3;

	private record AlertaDoDono(ServicoDeDocumentos.Alerta alerta, String dono) {

		String texto() {
			return alerta.tipo() + " — " + dono;
		}

	}

	private final ServicoDeDocumentos documentos;
	private final List<DonosComDocumentos> donos;

	AlertasNoInicio(ServicoDeDocumentos documentos, List<DonosComDocumentos> donos) {
		this.documentos = documentos;
		this.donos = donos;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		List<AlertaDoDono> todos = new ArrayList<>();
		for (DonosComDocumentos d : donos) {
			if (!d.perfis().contains(pedido.perfil())) {
				continue;
			}
			Map<UUID, String> ativos = d.ativos();
			for (ServicoDeDocumentos.Alerta a : documentos.alertas(d.donoTipo(), ativos.keySet(), pedido.hoje())) {
				todos.add(new AlertaDoDono(a, ativos.get(a.donoId())));
			}
		}
		long vencidos = contar(todos, SituacaoDoDocumento.VENCIDO);
		long criticos = contar(todos, SituacaoDoDocumento.CRITICO);
		long atencao = contar(todos, SituacaoDoDocumento.ATENCAO);
		List<Numero> detalhes = List.of(
				new Numero(vencidos, vencidos == 1 ? "vencido" : "vencidos", Severidade.BLOQUEANTE, null),
				new Numero(criticos, criticos == 1 ? "crítico" : "críticos", Severidade.CRITICO, null),
				new Numero(atencao, "atenção", Severidade.ATENCAO, null));
		List<Linha> urgentes = todos.stream()
			.sorted(Comparator.comparingLong((AlertaDoDono a) -> a.alerta().dias()).thenComparing(AlertaDoDono::texto))
			.limit(MAIS_URGENTES)
			.map(a -> new Linha(a.texto(), textoDaSituacao(a.alerta().dias()), severidade(a.alerta().situacao())))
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

	private static long contar(List<AlertaDoDono> todos, SituacaoDoDocumento situacao) {
		return todos.stream().filter(a -> a.alerta().situacao() == situacao).count();
	}

}
