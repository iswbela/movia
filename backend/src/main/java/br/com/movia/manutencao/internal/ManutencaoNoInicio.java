package br.com.movia.manutencao.internal;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * As OS no "Diário de hoje" (031b, RN-2): cada OS aberta hoje, pela abertura, "<b>Conserto do 1009</b> aberto
 * na oficina" (corretiva) ou "<b>Revisão do 1015</b> aberta na oficina" (preventiva), com o selo do status
 * de agora. Toda a gestão abre a Manutenção (024). Nenhum bloco e nenhum item em "Precisa de você agora".
 */
@Component
class ManutencaoNoInicio implements ContribuicaoDoInicio {

	private final ServicoDeManutencao servico;

	ManutencaoNoInicio(ServicoDeManutencao servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		if (!LugaresDoInicio.ve(LugaresDoInicio.GESTAO, pedido.acesso())) {
			return Contribuicao.VAZIA;
		}
		List<Fato> diario = servico.abertasNoDia(pedido.hoje()).stream().map(ManutencaoNoInicio::fato).toList();
		return new Contribuicao(List.of(), List.of(), diario);
	}

	private static Fato fato(ServicoDeManutencao.OrdemDeServico os) {
		boolean preventiva = "preventiva".equals(os.tipo());
		String destaque = (preventiva ? "Revisão do " : "Conserto do ") + os.veiculo();
		String texto = preventiva ? "aberta na oficina" : "aberto na oficina";
		Selo selo = selo(os.status());
		return new Fato(TipoDoFato.CONSERTO, LocalDateTime.ofInstant(os.abertura(), ServicoDeManutencao.FUSO),
				destaque, texto, selo.texto(), selo.cor(), LugaresDoInicio.GESTAO, null);
	}

	record Selo(String texto, Severidade cor) {
	}

	/** Aberta, em diagnóstico, aguardando peça ou em execução: "Em andamento"; concluída e cancelada. */
	static Selo selo(String status) {
		return switch (status) {
			case "concluida" -> new Selo("Resolvido", Severidade.POSITIVO);
			case "cancelada" -> new Selo("Cancelado", Severidade.NEUTRO);
			default -> new Selo("Em andamento", Severidade.INFORMATIVO);
		};
	}

}
