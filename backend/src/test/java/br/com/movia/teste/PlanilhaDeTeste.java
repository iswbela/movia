package br.com.movia.teste;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

/**
 * Planilhas fictícias geradas pelo próprio teste (demanda 012): um .xlsx mínimo, como o Excel salva
 * (textos em sharedStrings, datas como número com formato de data, fórmulas com o valor calculado
 * guardado), e o CSV do mesmo conteúdo. Cada valor de célula é {@code null} (vazia), {@link String},
 * {@link Number}, {@link LocalDate}, {@link Boolean} ou {@link Formula}.
 */
public final class PlanilhaDeTeste {

	/** Fórmula com o valor calculado guardado no arquivo. */
	public record Formula(String expressao, Object valor) {
	}

	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final LocalDate DIA_ZERO = LocalDate.of(1899, 12, 30);

	private final Map<String, TreeMap<Integer, List<Object>>> abas = new LinkedHashMap<>();

	public static PlanilhaDeTeste nova() {
		return new PlanilhaDeTeste();
	}

	/** Linha {@code numero} (1 = primeira linha da planilha) da aba, criando a aba se preciso. */
	public PlanilhaDeTeste linha(String aba, int numero, Object... valores) {
		List<Object> celulas = new ArrayList<>();
		for (Object v : valores) {
			celulas.add(v);
		}
		abas.computeIfAbsent(aba, a -> new TreeMap<>()).put(numero, celulas);
		return this;
	}

	public PlanilhaDeTeste aba(String aba) {
		abas.computeIfAbsent(aba, a -> new TreeMap<>());
		return this;
	}

	/** Troca uma célula (coluna a partir de 0) de uma linha que já existe. */
	public PlanilhaDeTeste trocar(String aba, int numero, int coluna, Object valor) {
		List<Object> celulas = abas.get(aba).get(numero);
		while (celulas.size() <= coluna) {
			celulas.add(null);
		}
		celulas.set(coluna, valor);
		return this;
	}

	public PlanilhaDeTeste remover(String aba, int numero) {
		abas.get(aba).remove(numero);
		return this;
	}

	public byte[] xlsx() {
		List<String> textos = new ArrayList<>();
		Map<String, Integer> indice = new LinkedHashMap<>();
		ByteArrayOutputStream bytes = new ByteArrayOutputStream();
		try (ZipOutputStream zip = new ZipOutputStream(bytes)) {
			List<String> nomes = new ArrayList<>(abas.keySet());
			StringBuilder tipos = new StringBuilder("""
					<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
					<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">\
					<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>\
					<Default Extension="xml" ContentType="application/xml"/>\
					<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>\
					<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>\
					<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>""");
			StringBuilder livro = new StringBuilder("""
					<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
					<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" \
					xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>""");
			StringBuilder relacoes = new StringBuilder("""
					<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
					<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">""");
			for (int i = 0; i < nomes.size(); i++) {
				int n = i + 1;
				tipos.append("<Override PartName=\"/xl/worksheets/sheet").append(n)
					.append(".xml\" ContentType=\"application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml\"/>");
				livro.append("<sheet name=\"").append(xml(nomes.get(i))).append("\" sheetId=\"").append(n)
					.append("\" r:id=\"rId").append(n).append("\"/>");
				relacoes.append("<Relationship Id=\"rId").append(n)
					.append("\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet\" Target=\"worksheets/sheet")
					.append(n)
					.append(".xml\"/>");
			}
			tipos.append("</Types>");
			livro.append("</sheets></workbook>");
			relacoes.append("<Relationship Id=\"rIdEstilos\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles\" Target=\"styles.xml\"/>")
				.append("<Relationship Id=\"rIdTextos\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings\" Target=\"sharedStrings.xml\"/>")
				.append("</Relationships>");
			gravar(zip, "[Content_Types].xml", tipos.toString());
			gravar(zip, "_rels/.rels", """
					<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
					<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">\
					<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>\
					</Relationships>""");
			gravar(zip, "xl/workbook.xml", livro.toString());
			gravar(zip, "xl/_rels/workbook.xml.rels", relacoes.toString());
			gravar(zip, "xl/styles.xml", """
					<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
					<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">\
					<numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts>\
					<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>\
					<fills count="1"><fill><patternFill patternType="none"/></fill></fills>\
					<borders count="1"><border/></borders>\
					<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>\
					<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>\
					<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>\
					</styleSheet>""");
			for (int i = 0; i < nomes.size(); i++) {
				gravar(zip, "xl/worksheets/sheet" + (i + 1) + ".xml", aba(abas.get(nomes.get(i)), textos, indice));
			}
			StringBuilder sst = new StringBuilder("""
					<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
					<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="%d" uniqueCount="%d">"""
				.formatted(textos.size(), textos.size()));
			for (String t : textos) {
				sst.append("<si><t xml:space=\"preserve\">").append(xml(t)).append("</t></si>");
			}
			sst.append("</sst>");
			gravar(zip, "xl/sharedStrings.xml", sst.toString());
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		return bytes.toByteArray();
	}

	private static String aba(TreeMap<Integer, List<Object>> linhas, List<String> textos, Map<String, Integer> indice) {
		StringBuilder s = new StringBuilder("""
				<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
				<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>""");
		linhas.forEach((numero, celulas) -> {
			s.append("<row r=\"").append(numero).append("\">");
			for (int c = 0; c < celulas.size(); c++) {
				Object v = celulas.get(c);
				if (v == null) {
					continue;
				}
				String ref = coluna(c) + numero;
				s.append(celula(ref, v, textos, indice));
			}
			s.append("</row>");
		});
		s.append("</sheetData></worksheet>");
		return s.toString();
	}

	private static String celula(String ref, Object v, List<String> textos, Map<String, Integer> indice) {
		if (v instanceof Formula f) {
			if (f.valor() instanceof String texto) {
				return "<c r=\"" + ref + "\" t=\"str\"><f>" + xml(f.expressao()) + "</f><v>" + xml(texto) + "</v></c>";
			}
			if (f.valor() instanceof LocalDate d) {
				return "<c r=\"" + ref + "\" s=\"1\"><f>" + xml(f.expressao()) + "</f><v>" + serial(d) + "</v></c>";
			}
			return "<c r=\"" + ref + "\"><f>" + xml(f.expressao()) + "</f><v>" + f.valor() + "</v></c>";
		}
		if (v instanceof String texto) {
			Integer i = indice.computeIfAbsent(texto, t -> {
				textos.add(t);
				return textos.size() - 1;
			});
			return "<c r=\"" + ref + "\" t=\"s\"><v>" + i + "</v></c>";
		}
		if (v instanceof LocalDate d) {
			return "<c r=\"" + ref + "\" s=\"1\"><v>" + serial(d) + "</v></c>";
		}
		if (v instanceof Boolean b) {
			return "<c r=\"" + ref + "\" t=\"b\"><v>" + (b ? 1 : 0) + "</v></c>";
		}
		if (v instanceof BigDecimal n) {
			return "<c r=\"" + ref + "\"><v>" + n.toPlainString() + "</v></c>";
		}
		return "<c r=\"" + ref + "\"><v>" + v + "</v></c>";
	}

	/** O conteúdo da primeira aba em CSV, com as linhas vazias no lugar (o nº da linha é o mesmo). */
	public byte[] csv(char separador, Charset codificacao) {
		TreeMap<Integer, List<Object>> linhas = abas.values().iterator().next();
		StringBuilder s = new StringBuilder();
		int ultima = linhas.isEmpty() ? 0 : linhas.lastKey();
		for (int n = 1; n <= ultima; n++) {
			List<Object> celulas = linhas.getOrDefault(n, List.of());
			List<String> campos = new ArrayList<>();
			for (Object v : celulas) {
				campos.add(campoCsv(textoCsv(v), separador));
			}
			s.append(String.join(String.valueOf(separador), campos)).append("\r\n");
		}
		return s.toString().getBytes(codificacao);
	}

	public byte[] csvWindows1252() {
		return csv(';', Charset.forName("windows-1252"));
	}

	public byte[] csvUtf8ComVirgula() {
		return csv(',', StandardCharsets.UTF_8);
	}

	private static String textoCsv(Object v) {
		if (v == null) {
			return "";
		}
		if (v instanceof Formula f) {
			return textoCsv(f.valor());
		}
		if (v instanceof LocalDate d) {
			return DATA.format(d);
		}
		if (v instanceof Boolean b) {
			return b ? "Sim" : "Não";
		}
		return v.toString();
	}

	private static String campoCsv(String texto, char separador) {
		if (texto.indexOf(separador) >= 0 || texto.contains("\"") || texto.contains("\n")) {
			return "\"" + texto.replace("\"", "\"\"") + "\"";
		}
		return texto;
	}

	private static long serial(LocalDate d) {
		return ChronoUnit.DAYS.between(DIA_ZERO, d);
	}

	static String coluna(int indice) {
		StringBuilder letras = new StringBuilder();
		int n = indice + 1;
		while (n > 0) {
			letras.insert(0, (char) ('A' + (n - 1) % 26));
			n = (n - 1) / 26;
		}
		return letras.toString();
	}

	private static String xml(String texto) {
		return texto.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
	}

	private static void gravar(ZipOutputStream zip, String nome, String conteudo) throws IOException {
		zip.putNextEntry(new ZipEntry(nome));
		zip.write(conteudo.getBytes(StandardCharsets.UTF_8));
		zip.closeEntry();
	}

}
