package br.com.movia.motoristas.internal;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.DonosComDocumentos;
import br.com.movia.documentos.TextosDosDocumentos;
import br.com.movia.empresas.Perfil;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Os motoristas no Início (019a): bloco "Motoristas" ("31 motoristas", "30 podem dirigir", "1 não
 * pode dirigir", com link para a lista filtrada), um item "Bloqueante · documento" por motorista que
 * não pode dirigir (o nome em negrito; o Início junta o conflito da escala do mesmo motorista pelo assunto
 * {@code motorista-<id>}) e os motoristas ativos para os alertas. Nada disso para a manutenção (013a,
 * RN-11). Escalados, reserva, folga e férias entram com a 015a.
 */
@Component
class MotoristasNoInicio implements ContribuicaoDoInicio, DonosComDocumentos {

	private final ServicoDeMotoristas servico;
	private final DocumentosDosDonos documentos;

	MotoristasNoInicio(ServicoDeMotoristas servico, DocumentosDosDonos documentos) {
		this.servico = servico;
		this.documentos = documentos;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		if (!perfis().contains(pedido.perfil())) {
			return Contribuicao.VAZIA;
		}
		List<Motorista> ativos = servico.listar().stream().filter(Motorista::isAtivo).toList();
		Map<UUID, DocumentosDosDonos.SituacaoDocumental> situacoes = documentos.situacoes(DonoTipo.MOTORISTA,
				ativos.stream().map(Motorista::getId).toList(), pedido.hoje());
		List<Item> itens = new ArrayList<>();
		for (Motorista m : ativos) {
			DocumentosDosDonos.SituacaoDocumental s = situacoes.get(m.getId());
			if (s != null && s.indisponivel()) {
				itens.add(new Item("Bloqueante · documento",
						m.getNome() + " não pode dirigir: " + TextosDosDocumentos.vencidos(s.vencidos()) + ".",
						Severidade.BLOQUEANTE, "Ver documentos",
						"/cadastros/motoristas/" + m.getId() + "?aba=documentos", s.vencidos().getFirst().validade(),
						perfis(), List.of(m.getNome()), "motorista-" + m.getId()));
			}
		}
		int naoPodem = itens.size();
		int podem = ativos.size() - naoPodem;
		Bloco bloco = new Bloco(LugaresDoInicio.FROTA_E_MOTORISTAS, LugaresDoInicio.BLOCO_MOTORISTAS, null,
				new Numero(ativos.size(), ativos.size() == 1 ? "motorista" : "motoristas", Severidade.NEUTRO, null),
				List.of(new Numero(podem, podem == 1 ? "pode dirigir" : "podem dirigir", Severidade.POSITIVO,
						"/cadastros/motoristas?situacao=pode"),
						new Numero(naoPodem, naoPodem == 1 ? "não pode dirigir" : "não podem dirigir",
								naoPodem > 0 ? Severidade.BLOQUEANTE : Severidade.NEUTRO,
								"/cadastros/motoristas?situacao=nao-pode")),
				List.of(), perfis());
		return new Contribuicao(List.of(bloco), itens);
	}

	@Override
	public DonoTipo donoTipo() {
		return DonoTipo.MOTORISTA;
	}

	@Override
	public Map<UUID, String> ativos() {
		Map<UUID, String> ativos = new LinkedHashMap<>();
		servico.listar().stream().filter(Motorista::isAtivo).forEach(m -> ativos.put(m.getId(), m.getNome()));
		return ativos;
	}

	/** Quem vê motoristas (o mesmo do {@code MotoristasController}): a gestão sem a manutenção. */
	@Override
	public Set<Perfil> perfis() {
		return LugaresDoInicio.SEM_MANUTENCAO;
	}

}
