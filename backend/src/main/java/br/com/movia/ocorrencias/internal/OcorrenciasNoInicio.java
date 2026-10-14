package br.com.movia.ocorrencias.internal;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.ocorrencias.OcorrenciasDaEmpresa.Resumo;

/**
 * As ocorrências no Início (023; Home v2, 031): um item "Quebra · em tratamento" em "Precisa de você agora"
 * por quebra ou acidente não resolvido [HIPÓTESE], com "Ver ocorrência", o prefixo em negrito e o resumo
 * ("1009 quebrou", "acidente com o 1009"). Para a manutenção, só o que ela vê (RN-4). O bloco "Ocorrências
 * abertas" saiu do Início com a 031: a lista fica em Ocorrências.
 */
@Component
class OcorrenciasNoInicio implements ContribuicaoDoInicio {

	private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM");

	private final ServicoDeOcorrencias servico;

	OcorrenciasNoInicio(ServicoDeOcorrencias servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		List<Resumo> abertas = servico.listar(pedido.perfil(), null)
			.stream()
			.filter(o -> !"resolvida".equals(o.status()))
			.toList();
		// 016c, RN-15: a ocorrência ligada a um aviso não gera item próprio; o item vem do aviso.
		java.util.Set<java.util.UUID> comAviso = servico.comAviso();
		List<Item> itens = new ArrayList<>();
		for (Resumo o : abertas) {
			if (("quebra".equals(o.tipo()) || "acidente".equals(o.tipo())) && !comAviso.contains(o.id())) {
				itens.add(new Item(rotulo(o), texto(o, pedido.hoje()), Severidade.CRITICO, "Ver ocorrência",
						"/ocorrencias/" + o.id(), o.data(), LugaresDoInicio.GESTAO,
						o.veiculo() == null ? List.of() : List.of(o.veiculo()), null, resumo(o.tipo(), o.veiculo())));
			}
		}
		return new Contribuicao(List.of(), itens);
	}

	/**
	 * O resumo do item (031, RN-6): "1009 quebrou" ou "acidente com o 1009"; sem veículo, "ônibus quebrou" ou
	 * "acidente sem ônibus informado". O aviso ligado à ocorrência (016c, pendências) escreve igual.
	 */
	static String resumo(String tipo, String veiculo) {
		if ("quebra".equals(tipo)) {
			return (veiculo != null ? veiculo : "ônibus") + " quebrou";
		}
		return veiculo != null ? "acidente com o " + veiculo : "acidente sem ônibus informado";
	}

	/** "Quebra · em tratamento", "Acidente · aberta". */
	private static String rotulo(Resumo o) {
		String tipo = "quebra".equals(o.tipo()) ? "Quebra" : "Acidente";
		return tipo + " · " + ("em_tratamento".equals(o.status()) ? "em tratamento" : "aberta");
	}

	/**
	 * "Ônibus 1009 quebrou na linha 302 às 05:28." [HIPÓTESE: o resumo do design sai de texto livre]. Sem
	 * linha, sem o trecho "na linha"; de outro dia, com a data ("em 05/10 às 22:41").
	 */
	static String texto(Resumo o, LocalDate hoje) {
		StringBuilder t = new StringBuilder();
		t.append(o.veiculo() != null ? "Ônibus " + o.veiculo() : "Um ônibus");
		t.append("quebra".equals(o.tipo()) ? " quebrou" : " se envolveu num acidente");
		if (o.linha() != null) {
			t.append(" na linha ").append(o.linha());
		}
		if (!o.data().equals(hoje)) {
			t.append(" em ").append(o.data().format(DIA));
		}
		return t.append(" às ").append(o.hora()).append('.').toString();
	}

}
