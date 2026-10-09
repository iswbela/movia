package br.com.movia.contas.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.springframework.stereotype.Component;

import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * As contas no Início (027), no cartão "Próximos 30 dias", só para quem vê financeiro, com os números do
 * resumo da tela:
 * <ul>
 * <li>principal "R$ 410.618,00 a receber", com o link para a aba A receber;</li>
 * <li>detalhes "+ R$ 24.200,00 em atraso" (vermelho, só quando há; abre A receber filtrada), "R$ 303.230,00
 * a pagar", "R$ 248.400,00 saldo hoje" e "R$ 355.788,00 saldo previsto" (verde; vermelho se negativo
 * [HIPÓTESE]);</li>
 * <li>sem saldo informado: "Saldo não informado", sem o saldo previsto [HIPÓTESE].</li>
 * </ul>
 * Os valores em reais vão em {@code Numero.valorFormatado} (ADR-027, ampliação da 026). Nenhum item em
 * "Precisa de você agora" [HIPÓTESE da demanda].
 */
@Component
class ContasNoInicio implements ContribuicaoDoInicio {

	static final String RECEBER = "/financeiro/contas?aba=receber";
	static final String EM_ATRASO = "/financeiro/contas?aba=receber&situacao=em_atraso";
	static final String PAGAR = "/financeiro/contas?aba=pagar";
	static final String CONTAS = "/financeiro/contas";
	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private final ServicoDeContas servico;

	ContasNoInicio(ServicoDeContas servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		ServicoDeContas.Resumo r = servico.consultar(pedido.hoje()).resumo();
		Numero principal = dinheiro(r.aReceber(), "a receber", Severidade.NEUTRO, RECEBER);
		List<Numero> detalhes = new ArrayList<>();
		if (r.emAtraso().signum() > 0) {
			detalhes.add(new Numero(arredondado(r.emAtraso()), "em atraso", Severidade.BLOQUEANTE, EM_ATRASO,
					"+ " + reais(r.emAtraso())));
		}
		detalhes.add(dinheiro(r.aPagar(), "a pagar", Severidade.NEUTRO, PAGAR));
		if (r.saldo() == null) {
			detalhes.add(new Numero(0, "não informado", Severidade.NEUTRO, CONTAS, "Saldo"));
		} else {
			detalhes.add(dinheiro(r.saldo().valor(), "saldo hoje", Severidade.NEUTRO, CONTAS));
			detalhes.add(dinheiro(r.saldoPrevisto(), "saldo previsto",
					r.saldoPrevisto().signum() < 0 ? Severidade.BLOQUEANTE : Severidade.POSITIVO, CONTAS));
		}
		Bloco bloco = new Bloco(LugaresDoInicio.PROXIMOS_30_DIAS, LugaresDoInicio.BLOCO_CONTAS, null, principal,
				detalhes, List.of(), LugaresDoInicio.FINANCEIRO);
		return new Contribuicao(List.of(bloco), List.of());
	}

	private static Numero dinheiro(BigDecimal valor, String rotulo, Severidade severidade, String link) {
		return new Numero(arredondado(valor), rotulo, severidade, link, reais(valor));
	}

	private static long arredondado(BigDecimal valor) {
		return valor.setScale(0, RoundingMode.HALF_UP).longValue();
	}

	/** 410618 vira "R$ 410.618,00"; -1500 vira "-R$ 1.500,00". */
	static String reais(BigDecimal valor) {
		DecimalFormat formato = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(PT_BR));
		return (valor.signum() < 0 ? "-" : "") + "R$ " + formato.format(valor.abs());
	}

}
