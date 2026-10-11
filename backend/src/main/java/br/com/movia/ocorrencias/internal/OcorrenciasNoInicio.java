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
 * As ocorrências no Início (023):
 * <ul>
 * <li>bloco "Ocorrências abertas" (lugar Alertas e ocorrências): "3 ocorrências abertas", com o link
 * para a lista filtrada por aberta e em tratamento. Para a manutenção, conta só o que ela vê (RN-4);</li>
 * <li>um item "Quebra · em tratamento" em "Precisa de você agora" por quebra ou acidente não resolvido
 * [HIPÓTESE], com "Ver ocorrência" e o prefixo em negrito.</li>
 * </ul>
 */
@Component
class OcorrenciasNoInicio implements ContribuicaoDoInicio {

	static final String LISTA_DAS_ABERTAS = "/ocorrencias?status=aberta,em_tratamento";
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
		long quantas = abertas.size();
		Bloco bloco = new Bloco(LugaresDoInicio.ALERTAS_E_OCORRENCIAS, LugaresDoInicio.BLOCO_OCORRENCIAS, null, null,
				List.of(new Numero(quantas, quantas == 1 ? "ocorrência aberta" : "ocorrências abertas",
						Severidade.NEUTRO, LISTA_DAS_ABERTAS)),
				List.of(), LugaresDoInicio.GESTAO);

		// 016c, RN-15: a ocorrência ligada a um aviso não gera item próprio; o item vem do aviso.
		java.util.Set<java.util.UUID> comAviso = servico.comAviso();
		List<Item> itens = new ArrayList<>();
		for (Resumo o : abertas) {
			if (("quebra".equals(o.tipo()) || "acidente".equals(o.tipo())) && !comAviso.contains(o.id())) {
				itens.add(new Item(rotulo(o), texto(o, pedido.hoje()), Severidade.CRITICO, "Ver ocorrência",
						"/ocorrencias/" + o.id(), o.data(), LugaresDoInicio.GESTAO,
						o.veiculo() == null ? List.of() : List.of(o.veiculo()), null));
			}
		}
		return new Contribuicao(List.of(bloco), itens);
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
