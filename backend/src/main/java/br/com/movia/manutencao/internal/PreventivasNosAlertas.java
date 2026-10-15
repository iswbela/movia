package br.com.movia.manutencao.internal;

import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.FonteDeAlertas;
import br.com.movia.documentos.PrazosDosAlertas;
import br.com.movia.documentos.SituacaoDoDocumento;

/**
 * As preventivas vencidas e próximas na tela de Alertas, no sino e no cartão do Início (017a),
 * calculadas na leitura pela regra da 024 (RN-2): só ônibus ativos e itens com situação. Vencida vai
 * para Vencido, próxima para Atenção (RN-2), com os limites da 024, não as faixas de documento.
 *
 * <p>017b: cada linha abre uma pendência de prazo (a fonte é o item do plano), que se encerra quando a
 * preventiva volta a ficar em dia (OS concluída, 024b) ou o item sai do plano.
 */
@Component
@Order(FonteDeAlertas.ORDEM_PREVENTIVAS)
class PreventivasNosAlertas implements FonteDeAlertas {

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private final ServicoDeManutencao servico;

	PreventivasNosAlertas(ServicoDeManutencao servico) {
		this.servico = servico;
	}

	@Override
	public String categoria() {
		return "preventiva";
	}

	@Override
	public boolean geraPrazo() {
		return true;
	}

	/**
	 * 017b, RN-9: "A preventiva está em dia: próxima em 363.629 km." (ou a data, quando decide por dias);
	 * o ônibus desativado e o item que saiu do plano cancelam a pendência.
	 */
	@Override
	public Optional<PrazosDosAlertas.Saida> saida(UUID fonte, LocalDate hoje) {
		Optional<ServicoDeManutencao.ItemComOnibus> lido = servico.itemDoPlano(fonte, hoje);
		if (lido.isEmpty()) {
			return Optional.of(new PrazosDosAlertas.Saida(true, "O item saiu do plano preventivo."));
		}
		ServicoDeManutencao.ItemComOnibus p = lido.get();
		ServicoDeManutencao.ItemDoPlano item = p.item();
		if (!p.ativo()) {
			String tipo = nomeDoTipo(p.tipo());
			return Optional.of(new PrazosDosAlertas.Saida(true,
					Character.toUpperCase(tipo.charAt(0)) + tipo.substring(1) + " " + item.veiculo() + " desativado."));
		}
		String proxima;
		if ("km".equals(item.medida()) && item.proximoKm() != null) {
			proxima = ": próxima em " + milhar(item.proximoKm()) + " km";
		}
		else if (item.proximaData() != null) {
			proxima = ": próxima em " + DATA.format(item.proximaData());
		}
		else {
			proxima = "";
		}
		return Optional.of(new PrazosDosAlertas.Saida(false, "A preventiva está em dia" + proxima + "."));
	}

	/**
	 * Do pior para o melhor (RN-6, [HIPÓTESE]): os decididos por km antes dos por dias e, em cada
	 * medida, do que falta menos (a vencida há mais) para o que falta mais.
	 */
	@Override
	public List<Alerta> alertas(LocalDate hoje) {
		return servico.planoDosAtivos(hoje)
			.stream()
			.filter(p -> RegrasDoPlano.Situacao.VENCIDA.codigo.equals(p.item().situacao())
					|| RegrasDoPlano.Situacao.PROXIMA.codigo.equals(p.item().situacao()))
			.sorted(Comparator.comparing((ServicoDeManutencao.ItemComOnibus p) -> !"km".equals(p.item().medida()))
				.thenComparingInt(PreventivasNosAlertas::faltam)
				.thenComparing(p -> p.item().veiculo())
				.thenComparing(p -> p.item().item()))
			.map(PreventivasNosAlertas::alerta)
			.toList();
	}

	private static Alerta alerta(ServicoDeManutencao.ItemComOnibus p) {
		ServicoDeManutencao.ItemDoPlano item = p.item();
		SituacaoDoDocumento grupo = RegrasDoPlano.Situacao.VENCIDA.codigo.equals(item.situacao())
				? SituacaoDoDocumento.VENCIDO : SituacaoDoDocumento.ATENCAO;
		boolean soPorKm = item.intervaloDias() == null;
		return new Alerta(grupo, item.item() + " — " + nomeDoTipo(p.tipo()) + " " + item.veiculo(), textoDoFaltam(item),
				soPorKm ? null : item.proximaData(), soPorKm ? "por km" : null, DonoTipo.VEICULO, item.veiculoId(), item,
				item.id(), resumo(item));
	}

	/**
	 * O prazo no histórico da pendência (017b, RN-19): "alinhamento e balanceamento vencida há 1.200 km" (por
	 * km) ou "revisão anual vence em 15/10/2026" (por dias).
	 */
	static String resumo(ServicoDeManutencao.ItemDoPlano p) {
		String nome = p.item().isEmpty() ? p.item() : Character.toLowerCase(p.item().charAt(0)) + p.item().substring(1);
		if ("km".equals(p.medida()) || p.proximaData() == null) {
			return nome + " " + textoDoFaltam(p);
		}
		return nome + (p.faltamDias() < 0 ? " venceu em " : " vence em ") + DATA.format(p.proximaData());
	}

	private static int faltam(ServicoDeManutencao.ItemComOnibus p) {
		ServicoDeManutencao.ItemDoPlano item = p.item();
		return "km".equals(item.medida()) ? item.faltamKm() : item.faltamDias();
	}

	/**
	 * O texto da coluna "Faltam" da aba Plano preventivo (024, {@code textoDoFaltam} da tela): "faltam
	 * 420 km", "vencida há 1.200 km", "falta 1 dia", "vencida há 3 dias", pela medida que decide.
	 */
	static String textoDoFaltam(ServicoDeManutencao.ItemDoPlano p) {
		if ("km".equals(p.medida())) {
			int km = p.faltamKm();
			return km < 0 ? "vencida há " + milhar(-km) + " km" : "faltam " + milhar(km) + " km";
		}
		int dias = p.faltamDias();
		if (dias < 0) {
			return "vencida há " + plural(-dias);
		}
		return (dias == 1 ? "falta " : "faltam ") + plural(dias);
	}

	/** "ônibus 1003", "micro 1015", "van 1018" (como nos alertas de documento, 016a). */
	static String nomeDoTipo(String tipo) {
		return "onibus".equals(tipo) ? "ônibus" : tipo;
	}

	private static String plural(int dias) {
		return milhar(dias) + (dias == 1 ? " dia" : " dias");
	}

	private static String milhar(int valor) {
		return NumberFormat.getIntegerInstance(PT_BR).format(valor);
	}

}
