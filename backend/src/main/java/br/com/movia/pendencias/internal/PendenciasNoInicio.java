package br.com.movia.pendencias.internal;

import java.time.LocalDateTime;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.pendencias.internal.ServicoDePendencias.Pendencia;

/**
 * As pendências abertas no Início (016b, RN-14; ADR-027): um item em "Precisa de você agora" por
 * pendência que o perfil vê, laranja ({@code CRITICO}) quando impede rodar e amarelo ({@code ATENCAO})
 * quando roda, com "Ver o aviso". Sem assunto: não se junta ao conflito da escala do mesmo ônibus nesta
 * demanda. Nenhum bloco novo nos cartões.
 */
@Component
class PendenciasNoInicio implements ContribuicaoDoInicio {

	static final String ACAO = "Ver o aviso";

	private final ServicoDePendencias servico;

	PendenciasNoInicio(ServicoDePendencias servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		if (!LugaresDoInicio.GESTAO.contains(pedido.perfil())) {
			return Contribuicao.VAZIA;
		}
		List<Item> itens = servico.abertas(pedido.perfil()).stream().map(this::item).toList();
		return new Contribuicao(List.of(), itens);
	}

	private Item item(Pendencia p) {
		Categoria c = Categoria.doCodigo(p.categoria()).orElseThrow();
		String texto;
		String destaque;
		if (p.alvo().motorista()) {
			destaque = p.alvo().rotulo();
			String dirige = c == Categoria.MOTORISTA_FALTOU ? "" : p.impedeRodar() ? ", não vai dirigir" : ", pode dirigir";
			texto = p.alvo().rotulo() + " " + c.fraseDoMotorista + dirige + ".";
		}
		else {
			destaque = p.alvo().prefixo();
			String tipo = p.alvo().rotulo().substring(0, 1).toUpperCase() + p.alvo().rotulo().substring(1);
			texto = tipo + " " + c.fraseDoVeiculo + (p.impedeRodar() ? ", não roda." : ", roda.");
		}
		texto += " Quem cuida: " + p.responsavel().rotulo() + servico.ate(p.prazo()) + ".";
		return new Item("Problema · " + c.minusculo, texto, p.impedeRodar() ? Severidade.CRITICO : Severidade.ATENCAO,
				ACAO, "/pendencias/" + p.id(), LocalDateTime.ofInstant(p.avisadaEm(), ServicoDePendencias.FUSO),
				p.alvo().motorista() ? LugaresDoInicio.SEM_MANUTENCAO : LugaresDoInicio.GESTAO, List.of(destaque), null,
				null);
	}

}
