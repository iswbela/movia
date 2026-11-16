package br.com.movia.importacao.internal;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.List;
import java.util.function.Function;

import org.dhatim.fastexcel.Workbook;
import org.dhatim.fastexcel.Worksheet;

import br.com.movia.importacao.ImportadorDePlanilha.Campo;
import br.com.movia.importacao.ImportadorDePlanilha.Preenchimento;

/**
 * O modelo da planilha (demanda 060a, RN-2), com o FastExcel (o mesmo da 047d): a aba "Dados" só com os títulos, que
 * são os rótulos dos campos (reconhecidos sozinhos, RN-4), e a aba "Instruções" com o que é obrigatório, como preencher
 * e um exemplo. O exemplo fica fora da aba Dados para não virar cadastro fictício (RN-3).
 */
final class ModeloDaPlanilha {

	static final String DADOS = "Dados";
	static final String INSTRUCOES = "Instruções";
	static final String TIPO = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

	/** Fundo dos títulos obrigatórios. */
	private static final String DESTAQUE = "FDE2E2";
	private static final int LINHA_DOS_TITULOS = 3;

	private ModeloDaPlanilha() {
	}

	static byte[] escrever(List<Campo> campos, Function<Campo, Preenchimento> preenchimento) {
		ByteArrayOutputStream saida = new ByteArrayOutputStream();
		try {
			Workbook planilha = new Workbook(saida, "Movia", "1.0");
			dados(planilha.newWorksheet(DADOS), campos);
			instrucoes(planilha.newWorksheet(INSTRUCOES), campos, preenchimento);
			planilha.finish();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return saida.toByteArray();
	}

	private static void dados(Worksheet aba, List<Campo> campos) {
		for (int c = 0; c < campos.size(); c++) {
			Campo campo = campos.get(c);
			aba.value(0, c, campo.rotulo());
			aba.width(c, Math.max(14, campo.rotulo().length() + 4));
			if (campo.obrigatorio()) {
				aba.style(0, c).bold().fillColor(DESTAQUE).set();
			}
			else {
				aba.style(0, c).bold().set();
			}
		}
		aba.freezePane(0, 1);
	}

	private static void instrucoes(Worksheet aba, List<Campo> campos, Function<Campo, Preenchimento> preenchimento) {
		aba.value(0, 0, "Preencha a aba \"Dados\", uma linha por cadastro, e importe a planilha no Movia.");
		aba.value(1, 0, "Não mude os títulos da aba Dados: o Movia reconhece cada coluna pelo título. "
				+ "As colunas destacadas são obrigatórias. Os exemplos abaixo são fictícios.");
		List<String> titulos = List.of("Coluna", "Obrigatória", "Como preencher", "Exemplo");
		for (int c = 0; c < titulos.size(); c++) {
			aba.value(LINHA_DOS_TITULOS, c, titulos.get(c));
		}
		aba.range(LINHA_DOS_TITULOS, 0, LINHA_DOS_TITULOS, titulos.size() - 1).style().bold().set();
		aba.width(0, 28);
		aba.width(1, 12);
		aba.width(2, 70);
		aba.width(3, 24);
		int r = LINHA_DOS_TITULOS + 1;
		for (Campo campo : campos) {
			Preenchimento p = preenchimento.apply(campo);
			aba.value(r, 0, campo.rotulo());
			aba.value(r, 1, campo.obrigatorio() ? "Sim" : "Não");
			aba.value(r, 2, p.comoPreencher());
			aba.value(r, 3, p.exemplo());
			aba.style(r, 2).wrapText(true).set();
			r++;
		}
	}

}
