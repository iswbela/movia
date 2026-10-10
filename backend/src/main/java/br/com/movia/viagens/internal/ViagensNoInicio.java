package br.com.movia.viagens.internal;

import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.empresas.Perfil;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.viagens.ViagensDaEmpresa.Resumo;

/**
 * "Viagens de hoje" no Início (018a): o total, os números por status com o link para a aba Hoje já
 * filtrada e a linha do tempo, uma marca por viagem na saída prevista (sem as canceladas; com os
 * números de canceladas e não realizadas quando há, 018b). Os status são os gravados
 * (RN-8). A manutenção vê os números sem link, porque não abre a lista (RN-6). Nenhum item em
 * "Precisa de você agora".
 */
@Component
class ViagensNoInicio implements ContribuicaoDoInicio {

	private static final String LISTA = "/viagens?aba=hoje";

	private final ServicoDeViagens servico;

	ViagensNoInicio(ServicoDeViagens servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		List<Resumo> hoje = servico.doDia(pedido.hoje());
		boolean comLink = pedido.perfil() != Perfil.MANUTENCAO;
		long concluidas = contar(hoje, "concluida");
		long emAndamento = contar(hoje, "em_andamento");
		long programadas = contar(hoje, "programada");
		long canceladas = contar(hoje, "cancelada");
		long naoRealizadas = contar(hoje, "nao_realizada");
		long atrasadas = hoje.stream().filter(Resumo::acimaDaTolerancia).count();

		List<Numero> detalhes = new ArrayList<>(List.of(
				new Numero(concluidas, concluidas == 1 ? "concluída" : "concluídas", Severidade.POSITIVO,
						link(comLink, "&status=concluida")),
				new Numero(emAndamento, "em andamento", Severidade.INFORMATIVO, link(comLink, "&status=em_andamento")),
				new Numero(programadas, programadas == 1 ? "programada" : "programadas", Severidade.NEUTRO,
						link(comLink, "&status=programada"))));
		// 018b, RN-17: cancelada e não realizada só aparecem quando há, para a soma bater com o total.
		if (canceladas > 0) {
			detalhes.add(new Numero(canceladas, canceladas == 1 ? "cancelada" : "canceladas", Severidade.NEUTRO,
					link(comLink, "&status=cancelada")));
		}
		if (naoRealizadas > 0) {
			detalhes.add(new Numero(naoRealizadas, naoRealizadas == 1 ? "não realizada" : "não realizadas",
					Severidade.BLOQUEANTE, link(comLink, "&status=nao_realizada")));
		}
		detalhes.add(new Numero(atrasadas, (atrasadas == 1 ? "atrasada" : "atrasadas") + " acima da tolerância",
				atrasadas > 0 ? Severidade.BLOQUEANTE : Severidade.NEUTRO, link(comLink, "&problema=atraso")));

		List<Marca> linhaDoTempo = new ArrayList<>();
		for (Resumo v : hoje) {
			// 018b, RN-17: a cancelada não tem barra na linha do tempo.
			if (v.saidaPrevista() != null && !"cancelada".equals(v.status())) {
				Severidade cor = cor(v);
				linhaDoTempo.add(new Marca(v.saidaPrevista(), cor, v.numero() + " · " + v.saidaPrevista() + " · "
						+ textoDoStatus(v)));
			}
		}
		Bloco bloco = new Bloco(LugaresDoInicio.VIAGENS_DE_HOJE, LugaresDoInicio.BLOCO_VIAGENS, null,
				new Numero(hoje.size(), hoje.size() == 1 ? "viagem" : "viagens", Severidade.NEUTRO, link(comLink, "")),
				detalhes, List.of(), LugaresDoInicio.GESTAO, linhaDoTempo);
		return new Contribuicao(List.of(bloco), List.of());
	}

	private static long contar(List<Resumo> viagens, String status) {
		return viagens.stream().filter(v -> status.equals(v.status())).count();
	}

	private static String link(boolean comLink, String filtro) {
		return comLink ? LISTA + filtro : null;
	}

	/** Vermelha com atraso acima da tolerância ou não realizada; verde, azul ou cinza pelo status. */
	private static Severidade cor(Resumo v) {
		if (v.acimaDaTolerancia() || "nao_realizada".equals(v.status())) {
			return Severidade.BLOQUEANTE;
		}
		return switch (v.status()) {
			case "concluida" -> Severidade.POSITIVO;
			case "em_andamento" -> Severidade.INFORMATIVO;
			default -> Severidade.NEUTRO;
		};
	}

	private static String textoDoStatus(Resumo v) {
		String status = switch (v.status()) {
			case "concluida" -> v.acimaDaTolerancia() ? "concluída com atraso" : "concluída";
			case "em_andamento" -> "em andamento";
			case "cancelada" -> "cancelada";
			case "nao_realizada" -> "não realizada";
			default -> "programada";
		};
		return status;
	}

}
