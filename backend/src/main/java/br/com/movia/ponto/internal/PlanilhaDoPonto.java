package br.com.movia.ponto.internal;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.List;

import org.dhatim.fastexcel.Workbook;
import org.dhatim.fastexcel.Worksheet;

import br.com.movia.ponto.internal.ServicoDoPonto.DiaNaTela;
import br.com.movia.ponto.internal.ServicoDoPonto.MesCalculado;
import br.com.movia.ponto.internal.ServicoDoPonto.MotoristaNoMes;
import br.com.movia.ponto.internal.ServicoDoPonto.Totais;

/**
 * A planilha do mês para a folha (demanda 047d, RN-4), com o FastExcel (o mesmo da leitura da 012, ADR-031). O
 * layout da contabilidade é desconhecido [HIPÓTESE]: a primeira aba tem uma linha por motorista, com os mesmos totais
 * da lista do mês (CA-5); a segunda, o espelho dia a dia. As horas são números com o formato {@code [hh]:mm}: a
 * planilha mostra "08:30" e "176:30" e a contabilidade ainda consegue somar. O CPF vai mascarado, como na tela.
 */
final class PlanilhaDoPonto {

	static final String RESUMO = "Resumo do mês";
	static final String ESPELHO = "Espelho dia a dia";
	static final String TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

	private static final String HORAS = "[hh]:mm";
	private static final String DATA = "dd/mm/yyyy";
	private static final String[] SEMANA = { "seg", "ter", "qua", "qui", "sex", "sáb", "dom" };

	private PlanilhaDoPonto() {
	}

	/** "ponto-2026-09.xlsx", ou "ponto-2026-09-PREVIA.xlsx" no mês aberto (CA-5). */
	static String nome(YearMonth mes, boolean fechado) {
		return "ponto-" + mes + (fechado ? "" : "-PREVIA") + ".xlsx";
	}

	static byte[] escrever(MesCalculado mes) {
		ByteArrayOutputStream saida = new ByteArrayOutputStream();
		try {
			Workbook planilha = new Workbook(saida, "Movia", "1.0");
			resumo(planilha.newWorksheet(RESUMO), mes);
			espelho(planilha.newWorksheet(ESPELHO), mes);
			planilha.finish();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return saida.toByteArray();
	}

	private static void resumo(Worksheet aba, MesCalculado mes) {
		cabecalho(aba, List.of("Motorista", "CPF", "Matrícula", "Dias trabalhados", "Horas trabalhadas",
				"Extras " + mes.regras().extraUtil() + "%", "Extras " + mes.regras().extraDomingo() + "%",
				"Noturnas (reduzidas)", "Dias incompletos", "Infrações"),
				new double[] { 28, 17, 12, 10, 12, 10, 10, 12, 10, 10 });
		int r = 1;
		for (MotoristaNoMes m : mes.motoristas()) {
			Totais t = m.totais();
			aba.value(r, 0, t.nome());
			aba.value(r, 1, t.cpf());
			// Matrícula: o cadastro de motoristas ainda não tem o campo; a coluna fica vazia (RN-4, "se houver").
			aba.value(r, 3, t.dias());
			horas(aba, r, 4, t.trabalhado());
			horas(aba, r, 5, t.extraUtil());
			horas(aba, r, 6, t.extraDomingo());
			horas(aba, r, 7, t.noturno());
			aba.value(r, 8, t.incompletos());
			aba.value(r, 9, t.infracoes());
			r++;
		}
	}

	private static void espelho(Worksheet aba, MesCalculado mes) {
		cabecalho(aba, List.of("Motorista", "CPF", "Data", "Dia", "Batidas", "Trabalhado",
				"Extra " + mes.regras().extraUtil() + "%", "Extra " + mes.regras().extraDomingo() + "%",
				"Noturno (reduzido)", "Situação", "Infrações"),
				new double[] { 28, 17, 12, 6, 34, 11, 10, 10, 12, 24, 40 });
		int r = 1;
		for (MotoristaNoMes m : mes.motoristas()) {
			for (DiaNaTela d : m.dias()) {
				if (d.batidas().isEmpty() && d.viagens().isEmpty() && d.infracoes().isEmpty()) {
					continue;
				}
				aba.value(r, 0, m.totais().nome());
				aba.value(r, 1, m.totais().cpf());
				data(aba, r, 2, d.data());
				aba.value(r, 3, SEMANA[d.data().getDayOfWeek().getValue() - 1]);
				aba.value(r, 4, String.join(" · ", d.batidas().stream().map(ServicoDoPonto.BatidaNaTela::hora).toList()));
				if (d.trabalhado() != null) {
					horas(aba, r, 5, d.trabalhado());
					horas(aba, r, 6, d.extraUtil());
					horas(aba, r, 7, d.extraDomingo());
					horas(aba, r, 8, d.noturno());
				}
				aba.value(r, 9, situacao(d));
				aba.value(r, 10, String.join("; ", d.infracoes().stream().map(ServicoDoPonto.InfracaoNaTela::selo).toList()));
				r++;
			}
		}
	}

	/** "Incompleto", "Viagem fora do ponto", "Sem batida", ou vazio no dia sem pendência. */
	static String situacao(DiaNaTela d) {
		List<String> partes = new ArrayList<>();
		if (d.incompleto()) {
			partes.add("Incompleto");
		}
		if (d.batidas().isEmpty()) {
			partes.add("Sem batida");
		}
		if (d.foraDoPonto()) {
			partes.add("Viagem fora do ponto");
		}
		return String.join("; ", partes);
	}

	private static void cabecalho(Worksheet aba, List<String> titulos, double[] larguras) {
		for (int c = 0; c < titulos.size(); c++) {
			aba.value(0, c, titulos.get(c));
			aba.width(c, larguras[c]);
		}
		aba.range(0, 0, 0, titulos.size() - 1).style().bold().set();
		aba.freezePane(1, 1);
	}

	/** Minutos como fração do dia, no formato {@code [hh]:mm} (RN-4: horas em HH:MM). */
	private static void horas(Worksheet aba, int r, int c, int minutos) {
		aba.value(r, c, minutos / 1440.0);
		aba.style(r, c).format(HORAS).set();
	}

	private static void data(Worksheet aba, int r, int c, LocalDate dia) {
		aba.value(r, c, dia);
		aba.style(r, c).format(DATA).set();
	}

}
