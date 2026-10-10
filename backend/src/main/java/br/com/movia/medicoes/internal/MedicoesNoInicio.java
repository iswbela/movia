package br.com.movia.medicoes.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.stereotype.Component;

import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.medicoes.MedicoesDaEmpresa.Resumo;

/**
 * As medições do mês anterior no Início (026), no cartão "Setembro" (lugar Mês anterior), só para quem vê
 * financeiro:
 * <ul>
 * <li>principal "R$ 410.535,00 valor medido", com o link para a lista;</li>
 * <li>detalhe "99,1% pontualidade" (RN-3, sobre o total), que a tela mostra grande ao lado do valor;</li>
 * <li>a faixa com um segmento por medição, verde para cada faturada, e a legenda "Só 1 de 5 medições foi
 * faturada", laranja como no design, com o link para a lista filtrada por faturada;</li>
 * <li>sem medição no mês: "R$ 0,00 valor medido", sem faixa, e a linha "Nenhuma medição no mês"
 * [HIPÓTESE].</li>
 * </ul>
 * Os valores em reais e em percentual vão em {@code Numero.valorFormatado} (ADR-027, ampliação da 026).
 * Nenhum item em "Precisa de você agora".
 */
@Component
class MedicoesNoInicio implements ContribuicaoDoInicio {

	static final String LISTA = "/financeiro/medicoes";
	static final String LISTA_DAS_FATURADAS = "/financeiro/medicoes?status=faturada";
	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private final ServicoDeMedicoes servico;

	MedicoesNoInicio(ServicoDeMedicoes servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		List<Resumo> medicoes = servico.daCompetencia(YearMonth.from(pedido.hoje()).minusMonths(1));
		BigDecimal total = medicoes.stream().map(Resumo::valor).reduce(BigDecimal.ZERO, BigDecimal::add);
		Numero principal = new Numero(total.setScale(0, RoundingMode.HALF_UP).longValue(), "valor medido",
				Severidade.NEUTRO, LISTA, reais(total));

		List<Numero> detalhes = new ArrayList<>();
		List<Linha> lista = List.of();
		Faixa faixa = null;
		if (medicoes.isEmpty()) {
			lista = List.of(new Linha("Nenhuma medição no mês", "", Severidade.NEUTRO));
		} else {
			int realizadas = medicoes.stream().mapToInt(Resumo::realizadas).sum();
			int atrasos = medicoes.stream().mapToInt(Resumo::atrasos).sum();
			BigDecimal pontualidade = ServicoDeMedicoes.pontualidade(realizadas, atrasos);
			if (pontualidade != null) {
				detalhes.add(new Numero(pontualidade.setScale(0, RoundingMode.HALF_UP).longValue(), "pontualidade",
						Severidade.NEUTRO, LISTA, percentual(pontualidade)));
			}
			Numero faturadas = faturadas(medicoes);
			faixa = new Faixa(medicoes.size(), (int) faturadas.valor(), faturadas);
		}
		Bloco bloco = new Bloco(LugaresDoInicio.MES_ANTERIOR, LugaresDoInicio.BLOCO_MEDICOES, null, principal, detalhes,
				lista, LugaresDoInicio.FINANCEIRO, null, null, faixa);
		return new Contribuicao(List.of(bloco), List.of());
	}

	/**
	 * "Só 1 de 5 medições foi faturada" (laranja); "Só 2 de 5 medições foram faturadas"; "Nenhuma de 5
	 * medições foi faturada"; "5 de 5 medições faturadas" (verde) [HIPÓTESE nos textos fora da massa].
	 */
	static Numero faturadas(List<Resumo> medicoes) {
		int total = medicoes.size();
		long faturadas = medicoes.stream().filter(m -> "faturada".equals(m.status())).count();
		if (faturadas == total) {
			return new Numero(faturadas, total == 1 ? "medição faturada" : "medições faturadas", Severidade.POSITIVO,
					LISTA_DAS_FATURADAS, faturadas + " de " + total);
		}
		String valor = faturadas == 0 ? "Nenhuma de " + total : "Só " + faturadas + " de " + total;
		String rotulo = (total == 1 ? "medição" : "medições") + (faturadas > 1 ? " foram faturadas" : " foi faturada");
		return new Numero(faturadas, rotulo, Severidade.CRITICO, LISTA_DAS_FATURADAS, valor);
	}

	/** 410535 vira "R$ 410.535,00". */
	static String reais(BigDecimal valor) {
		DecimalFormat formato = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(PT_BR));
		return "R$ " + formato.format(valor);
	}

	/** 99.1 vira "99,1%". */
	static String percentual(BigDecimal valor) {
		DecimalFormat formato = new DecimalFormat("0.0", DecimalFormatSymbols.getInstance(PT_BR));
		return formato.format(valor) + "%";
	}

}
