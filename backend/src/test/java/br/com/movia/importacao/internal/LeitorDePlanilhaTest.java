package br.com.movia.importacao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import org.junit.jupiter.api.Test;

import br.com.movia.importacao.Celula;
import br.com.movia.importacao.ImportadorDePlanilha;
import br.com.movia.teste.PlanilhaDeTeste;
import br.com.movia.teste.PlanilhaDeTeste.Formula;

/** Leitura da planilha (demanda 012, RN-5 e RN-6), sem banco. */
class LeitorDePlanilhaTest {

	static final ImportadorDePlanilha.Textos TEXTOS = new ImportadorDePlanilha.Textos(
			"A planilha não tem nenhuma linha de ônibus.",
			"A planilha passa de 5 MB. Apague as colunas que não são da frota ou envie um CSV.",
			"Nenhum ônibus novo para importar.", "A frota mudou desde a conferência. Confira de novo antes de importar.",
			List.of("Prefixo", "Placa"));

	static PlanilhaDeTeste exemplo() {
		return PlanilhaDeTeste.nova()
			.linha("Frota", 1, "Prefixo", "Placa", "Tipo", "Modelo", "Ano", "Lugares", "Km", "Vencimento CRLV", "Seguro",
					"Observação")
			.linha("Frota", 2, 1019, "RTA4C21", "Micro", "Volare W9 Fly", 2025, 30, null, LocalDate.of(2027, 3, 10), null,
					"Ônibus novo; Aferição pendente")
			.linha("Frota", 4, "1020", "RTB5F12", "Ônibus", "Mercedes-Benz OF-1721", 2024, 46, "12.430", "15/01/2027",
					"20/02/2027");
	}

	static LeitorDePlanilha.Planilha ler(String nome, byte[] conteudo) {
		return LeitorDePlanilha.ler(nome, conteudo, null, TEXTOS);
	}

	@Test
	void ca3_xlsxComTitulosDatasNumerosELinhaVaziaIgnorada() {
		LeitorDePlanilha.Planilha p = ler("frota-lessa-exemplo.xlsx", exemplo().xlsx());

		assertThat(p.abas()).containsExactly("Frota");
		assertThat(p.aba()).isEqualTo("Frota");
		assertThat(p.titulos()).containsExactly("Prefixo", "Placa", "Tipo", "Modelo", "Ano", "Lugares", "Km",
				"Vencimento CRLV", "Seguro", "Observação");
		assertThat(p.linhas()).extracting(LeitorDePlanilha.LinhaLida::numero).containsExactly(2, 4);
		List<Celula> l2 = p.linhas().getFirst().celulas();
		assertThat(l2.get(0).texto()).isEqualTo("1019");
		assertThat(l2.get(0).numero()).isEqualByComparingTo(new BigDecimal("1019"));
		assertThat(l2.get(6).vazia()).isTrue();
		assertThat(l2.get(7).data()).isEqualTo(LocalDate.of(2027, 3, 10));
		assertThat(l2.get(7).texto()).isEqualTo("10/03/2027");
		assertThat(l2.get(9).texto()).isEqualTo("Ônibus novo; Aferição pendente");
		assertThat(p.linhas().get(1).celulas().get(6).texto()).isEqualTo("12.430");
	}

	@Test
	void rn5_formulaValePeloValorCalculadoGuardado() {
		byte[] xlsx = PlanilhaDeTeste.nova()
			.linha("Frota", 1, "Prefixo", "Placa", "Ano", "Vencimento CRLV", "Modelo")
			.linha("Frota", 2, new Formula("1000+19", 1019), "RTA4C21", new Formula("2024+1", 2025),
					new Formula("DATE(2027,3,10)", LocalDate.of(2027, 3, 10)), new Formula("\"Volare\"", "Volare"))
			.xlsx();

		List<Celula> c = ler("f.xlsx", xlsx).linhas().getFirst().celulas();

		assertThat(c.get(0).texto()).isEqualTo("1019");
		assertThat(c.get(2).texto()).isEqualTo("2025");
		assertThat(c.get(3).data()).isEqualTo(LocalDate.of(2027, 3, 10));
		assertThat(c.get(4).texto()).isEqualTo("Volare");
	}

	@Test
	void rn6_colunaSemTituloViraALetraDoExcelOuONumeroNoCsv() {
		PlanilhaDeTeste p = PlanilhaDeTeste.nova()
			.linha("Frota", 1, "Prefixo", null, "Placa", null, null, null)
			.linha("Frota", 2, "1019", "x", "RTA4C21", null, null, "obs");

		assertThat(ler("f.xlsx", p.xlsx()).titulos()).containsExactly("Prefixo", "Coluna B", "Placa", "Coluna D",
				"Coluna E", "Coluna F");
		assertThat(ler("f.csv", p.csvWindows1252()).titulos()).containsExactly("Prefixo", "Coluna 2", "Placa",
				"Coluna 4", "Coluna 5", "Coluna 6");
	}

	@Test
	void ca5_csvWindows1252ComPontoEVirgulaEUtf8ComVirgulaDaoOMesmo() {
		PlanilhaDeTeste p = exemplo();
		LeitorDePlanilha.Planilha latin = ler("frota-lessa-exemplo.csv", p.csvWindows1252());
		LeitorDePlanilha.Planilha utf8 = ler("frota-lessa-exemplo.csv", p.csvUtf8ComVirgula());
		byte[] comBom = concatenar(new byte[] { (byte) 0xEF, (byte) 0xBB, (byte) 0xBF }, p.csvUtf8ComVirgula());

		assertThat(latin.titulos()).isEqualTo(utf8.titulos()).contains("Observação");
		assertThat(ler("f.csv", comBom).titulos()).isEqualTo(latin.titulos());
		assertThat(latin.linhas()).extracting(LeitorDePlanilha.LinhaLida::numero).containsExactly(2, 4);
		assertThat(textos(latin)).isEqualTo(textos(utf8));
		assertThat(latin.linhas().getFirst().celulas().get(9).texto()).isEqualTo("Ônibus novo; Aferição pendente");
		assertThat(latin.linhas().get(1).celulas().get(2).texto()).isEqualTo("Ônibus");
	}

	@Test
	void ca5_variasAbas_aPrimeiraComDadosEEscolhida_eOutraAbaPodeSerLida() {
		byte[] xlsx = PlanilhaDeTeste.nova()
			.linha("Instruções", 1, "Preencha uma linha por ônibus.")
			.linha("Frota", 1, "Prefixo", "Placa")
			.linha("Frota", 2, "1019", "RTA4C21")
			.xlsx();

		LeitorDePlanilha.Planilha p = ler("f.xlsx", xlsx);
		assertThat(p.abas()).containsExactly("Instruções", "Frota");
		assertThat(p.aba()).isEqualTo("Frota");

		assertThatThrownBy(() -> LeitorDePlanilha.ler("f.xlsx", xlsx, "Instruções", TEXTOS))
			.hasMessage("A planilha não tem nenhuma linha de ônibus.");
	}

	@Test
	void ca4_arquivosRecusados() {
		byte[] xls = concatenar(new byte[] { (byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0, (byte) 0xA1, (byte) 0xB1 },
				new byte[512]);
		byte[] pdf = "%PDF-1.4\n...".getBytes(StandardCharsets.US_ASCII);

		assertThatThrownBy(() -> ler("frota.xls", xls)).hasMessage(LeitorDePlanilha.FORMATO_NAO_ACEITO);
		assertThatThrownBy(() -> ler("frota.pdf", pdf)).hasMessage(LeitorDePlanilha.FORMATO_NAO_ACEITO);
		assertThatThrownBy(() -> ler("frota.ods", exemplo().xlsx())).hasMessage(LeitorDePlanilha.FORMATO_NAO_ACEITO);
		assertThatThrownBy(() -> ler("texto.xlsx", "Prefixo;Placa\n1019;RTA4C21\n".getBytes(StandardCharsets.UTF_8)))
			.hasMessage(LeitorDePlanilha.FORMATO_NAO_ACEITO);
		assertThatThrownBy(() -> ler("frota.csv", exemplo().xlsx())).hasMessage(LeitorDePlanilha.FORMATO_NAO_ACEITO);
		assertThatThrownBy(() -> ler("grande.xlsx", new byte[6 * 1024 * 1024])).hasMessage(TEXTOS.grandeDemais());
		assertThatThrownBy(() -> ler("frota.xlsx", comLinhas(501).xlsx()))
			.hasMessage("A planilha tem mais de 500 linhas. Divida em partes menores e importe uma de cada vez.");
		assertThat(ler("frota.xlsx", comLinhas(500).xlsx()).linhas()).hasSize(500);
		byte[] corrompido = Arrays.copyOf(exemplo().xlsx(), 300);
		assertThatThrownBy(() -> ler("frota.xlsx", corrompido)).hasMessage(LeitorDePlanilha.NAO_ABRE);
		assertThatThrownBy(() -> ler("protegida.xlsx", xls)).hasMessage(LeitorDePlanilha.NAO_ABRE);
		byte[] soCabecalho = PlanilhaDeTeste.nova().linha("Frota", 1, "Prefixo", "Placa").xlsx();
		assertThatThrownBy(() -> ler("frota.xlsx", soCabecalho)).hasMessage("A planilha não tem nenhuma linha de ônibus.");
		assertThatThrownBy(() -> ler("frota.csv", new byte[0])).hasMessage("A planilha não tem nenhuma linha de ônibus.");
	}

	@Test
	void ca4_xlsxQueDescompactadoPassaDe1GbERecusadoSemEsgotarAMemoria() throws IOException {
		byte[] bomba = bomba();
		assertThat(bomba.length).isLessThan(2 * 1024 * 1024);

		assertThatThrownBy(() -> ler("frota.xlsx", bomba)).hasMessage(LeitorDePlanilha.NAO_ABRE);
	}

	/** Um .xlsx de cerca de 1 MB cuja aba, descompactada, tem mais de 1 GB. */
	static byte[] bomba() throws IOException {
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
			zip.setLevel(9);
			byte[] modelo = exemplo().xlsx();
			try (var original = new java.util.zip.ZipInputStream(new java.io.ByteArrayInputStream(modelo))) {
				ZipEntry e;
				while ((e = original.getNextEntry()) != null) {
					if (e.getName().equals("xl/worksheets/sheet1.xml")) {
						continue;
					}
					zip.putNextEntry(new ZipEntry(e.getName()));
					original.transferTo(zip);
					zip.closeEntry();
				}
			}
			zip.putNextEntry(new ZipEntry("xl/worksheets/sheet1.xml"));
			byte[] espacos = new byte[1024 * 1024];
			Arrays.fill(espacos, (byte) ' ');
			for (int i = 0; i < 1025; i++) {
				zip.write(espacos);
			}
			zip.closeEntry();
		}
		return bytes.toByteArray();
	}

	static PlanilhaDeTeste comLinhas(int quantas) {
		PlanilhaDeTeste p = PlanilhaDeTeste.nova().linha("Frota", 1, "Prefixo", "Placa");
		for (int i = 0; i < quantas; i++) {
			p.linha("Frota", i + 2, String.valueOf(2000 + i), "RTA4C21");
		}
		return p;
	}

	private static List<List<String>> textos(LeitorDePlanilha.Planilha p) {
		return p.linhas().stream().map(l -> l.celulas().stream().map(Celula::texto).toList()).toList();
	}

	private static byte[] concatenar(byte[] a, byte[] b) {
		byte[] c = Arrays.copyOf(a, a.length + b.length);
		System.arraycopy(b, 0, c, a.length, b.length);
		return c;
	}

}
