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
 * resumo da tela, que ela mostra como 4 valores grandes, em reais sem os centavos, como no design A1:
 * <ul>
 * <li>principal "R$ 410.618 a receber", com o link para a aba A receber, e embaixo dele (apoio) "+ R$ 24.200
 * em atraso" (vermelho, só quando há; abre A receber filtrada);</li>
 * <li>detalhes "R$ 303.230 a pagar", "R$ 248.400 saldo hoje" e "R$ 355.788 saldo previsto" (verde; vermelho
 * se negativo [HIPÓTESE]), com o apoio "se tudo for pago e recebido";</li>
 * <li>sem saldo informado: "Não informado" no saldo hoje, sem o saldo previsto [HIPÓTESE].</li>
 * </ul>
 * Os valores em reais vão em {@code Numero.valorFormatado} (ADR-027, ampliação da 026). Nenhum item em
 * "Precisa de você agora" [HIPÓTESE da demanda].
 */
@Component
class ContasNoInicio implements ContribuicaoDoInicio {

	// 030a, RN-1: a receber, em atraso e a pagar abrem o Financeiro no estado equivalente; 030b: o saldo de hoje
	// e o previsto abrem o Financeiro no Caixa projetado.
	static final String RECEBER = "/financeiro?aba=receber";
	static final String EM_ATRASO = "/financeiro?aba=receber&periodo=ano&status=vencida";
	static final String PAGAR = "/financeiro?aba=pagar";
	static final String CAIXA = "/financeiro?ver=caixa";
	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private final ServicoDeContas servico;

	ContasNoInicio(ServicoDeContas servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		ServicoDeContas.Resumo r = servico.resumo(pedido.hoje());
		Numero emAtraso = r.emAtraso().signum() > 0 ? new Numero(arredondado(r.emAtraso()), "em atraso",
				Severidade.BLOQUEANTE, EM_ATRASO, "+ " + reais(r.emAtraso())) : null;
		Numero principal = dinheiro(r.aReceber(), "a receber", Severidade.NEUTRO, RECEBER, emAtraso);
		List<Numero> detalhes = new ArrayList<>();
		detalhes.add(dinheiro(r.aPagar(), "a pagar", Severidade.NEUTRO, PAGAR, null));
		if (r.saldo() == null) {
			detalhes.add(new Numero(0, "saldo hoje", Severidade.NEUTRO, CAIXA, "Não informado"));
		} else {
			detalhes.add(dinheiro(r.saldo().valor(), "saldo hoje", Severidade.NEUTRO, CAIXA, null));
			Severidade previsto = r.saldoPrevisto().signum() < 0 ? Severidade.BLOQUEANTE : Severidade.POSITIVO;
			detalhes.add(dinheiro(r.saldoPrevisto(), "saldo previsto", previsto, CAIXA,
					new Numero(0, "se tudo for pago e recebido", previsto, null, "")));
		}
		Bloco bloco = new Bloco(LugaresDoInicio.PROXIMOS_30_DIAS, LugaresDoInicio.BLOCO_CONTAS, null, principal,
				detalhes, List.of(), LugaresDoInicio.FINANCEIRO);
		return new Contribuicao(List.of(bloco), List.of());
	}

	private static Numero dinheiro(BigDecimal valor, String rotulo, Severidade severidade, String link,
			Numero apoio) {
		return new Numero(arredondado(valor), rotulo, severidade, link, reais(valor), apoio);
	}

	private static long arredondado(BigDecimal valor) {
		return valor.setScale(0, RoundingMode.HALF_UP).longValue();
	}

	/** 410617,60 vira "R$ 410.618"; -1500 vira "-R$ 1.500": o cartão do Início, sem os centavos. */
	static String reais(BigDecimal valor) {
		DecimalFormat formato = new DecimalFormat("#,##0", DecimalFormatSymbols.getInstance(PT_BR));
		formato.setRoundingMode(RoundingMode.HALF_UP);
		return (valor.signum() < 0 ? "-" : "") + "R$ " + formato.format(valor.abs());
	}

}
