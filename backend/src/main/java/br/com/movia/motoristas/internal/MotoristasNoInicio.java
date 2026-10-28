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
import br.com.movia.empresas.Permissao;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Os motoristas no Início (019a; Home v2, 031): um item "Bloqueante · documento" por motorista que não pode
 * dirigir (o nome em negrito, o resumo "Rogério Campos não pode dirigir"; o Início junta o conflito da escala
 * do mesmo motorista pelo assunto {@code motorista-<id>}) e os motoristas ativos para os alertas. Nada disso
 * para a manutenção (013a, RN-11). O bloco "Motoristas" saiu do Início com a 031: os números ficam nas
 * listas filtradas.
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
		if (!LugaresDoInicio.ve(exige(), pedido.acesso())) {
			return Contribuicao.VAZIA;
		}
		List<Motorista> ativos = servico.listarQueDirigem();
		Map<UUID, DocumentosDosDonos.SituacaoDocumental> situacoes = documentos.situacoes(DonoTipo.MOTORISTA,
				ativos.stream().map(Motorista::getId).toList(), pedido.hoje());
		List<Item> itens = new ArrayList<>();
		for (Motorista m : ativos) {
			DocumentosDosDonos.SituacaoDocumental s = situacoes.get(m.getId());
			if (s != null && s.indisponivel()) {
				itens.add(new Item("Bloqueante · documento",
						m.getNome() + " não pode dirigir: "
								+ TextosDosDocumentos.vencidos(s.vencidos(), pedido.foraDoSistema()) + ".",
						Severidade.BLOQUEANTE, "Ver documentos",
						"/motoristas/" + m.getId() + "?aba=documentos", s.vencidos().getFirst().validade(),
						exige(), List.of(m.getNome()), "motorista-" + m.getId(), m.getNome() + " não pode dirigir"));
			}
		}
		return new Contribuicao(List.of(), itens);
	}

	@Override
	public DonoTipo donoTipo() {
		return DonoTipo.MOTORISTA;
	}

	@Override
	public Map<UUID, String> ativos() {
		Map<UUID, String> ativos = new LinkedHashMap<>();
		// Alertas de documento só de quem tem o cargo Motorista (051b, RN-3).
		servico.listarQueDirigem().forEach(m -> ativos.put(m.getId(), m.getNome()));
		return ativos;
	}

	/** Quem vê motoristas (o mesmo do {@code MotoristasController}): quem tem {@code acessar_operadores}. */
	@Override
	public Set<Permissao> exige() {
		return LugaresDoInicio.SEM_MANUTENCAO;
	}

}
