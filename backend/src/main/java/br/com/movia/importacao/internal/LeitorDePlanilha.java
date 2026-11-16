package br.com.movia.importacao.internal;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Stream;

import org.apache.commons.compress.archivers.zip.ZipArchiveEntry;
import org.apache.commons.compress.archivers.zip.ZipFile;
import org.apache.commons.compress.utils.SeekableInMemoryByteChannel;
import org.dhatim.fastexcel.reader.Cell;
import org.dhatim.fastexcel.reader.ReadableWorkbook;
import org.dhatim.fastexcel.reader.ReadingOptions;
import org.dhatim.fastexcel.reader.Row;
import org.dhatim.fastexcel.reader.Sheet;

import br.com.movia.importacao.Celula;
import br.com.movia.importacao.ImportadorDePlanilha;

/**
 * Lê a planilha enviada (demanda 012, RN-5 e RN-6), sem guardar nada: .xlsx (Excel 2007 em diante,
 * pela biblioteca FastExcel, em fluxo) ou CSV ({@code ;} ou {@code ,}, UTF-8 ou Windows-1252). O tipo é
 * conferido pelo conteúdo. Antes de abrir o .xlsx, o pacote é descompactado com limite de bytes e de
 * entradas, pelo diretório central (o mesmo que a biblioteca usa): um arquivo feito para travar a leitura
 * é recusado como "não abre", sem esgotar a memória.
 */
final class LeitorDePlanilha {

	static final int LIMITE_DE_BYTES = 5 * 1024 * 1024;
	static final int LIMITE_DE_LINHAS = 500;
	/** Bytes descompactados do .xlsx inteiro: uma frota de 500 linhas fica muito abaixo disso. */
	static final long LIMITE_DESCOMPACTADO = 50L * 1024 * 1024;
	static final int LIMITE_DE_ENTRADAS = 1000;
	/** Colunas lidas por linha; as que passam disso são ignoradas (nenhuma planilha de frota chega perto). */
	static final int LIMITE_DE_COLUNAS = 100;

	static final String FORMATO_NAO_ACEITO = "Envie uma planilha do Excel (.xlsx) ou um arquivo CSV. Se a sua é .xls, "
			+ "abra no Excel e use “Salvar como” › Pasta de Trabalho do Excel (.xlsx).";
	static final String LINHAS_DEMAIS = "A planilha tem mais de 500 linhas. Divida em partes menores e importe uma de "
			+ "cada vez.";
	static final String NAO_ABRE = "Não foi possível ler a planilha. Abra no Excel, salve de novo como .xlsx ou CSV e "
			+ "tente outra vez.";

	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final Charset WINDOWS_1252 = Charset.forName("windows-1252");

	/** Uma linha de dados com algum valor: o número na planilha e as células, uma por coluna. */
	record LinhaLida(int numero, List<Celula> celulas) {
	}

	/**
	 * @param abas as abas do .xlsx, na ordem do arquivo; vazia no CSV
	 * @param aba a aba lida; nula no CSV
	 * @param titulos um por coluna ("Coluna F" quando não tem título)
	 */
	record Planilha(List<String> abas, String aba, List<String> titulos, List<LinhaLida> linhas) {
	}

	/** A planilha não serve: a mensagem é a da tela (422). */
	static final class PlanilhaRecusada extends RuntimeException {

		PlanilhaRecusada(String mensagem) {
			super(mensagem);
		}

	}

	private LeitorDePlanilha() {
	}

	/**
	 * @param aba a aba escolhida no seletor; nula para a primeira aba com dados
	 */
	static Planilha ler(String nome, byte[] conteudo, String aba, ImportadorDePlanilha.Textos textos) {
		if (conteudo.length > LIMITE_DE_BYTES) {
			throw new PlanilhaRecusada(textos.grandeDemais());
		}
		String extensao = extensao(nome);
		Planilha planilha = switch (extensao) {
			case "xlsx" -> lerXlsx(conteudo, aba);
			case "csv" -> lerCsv(conteudo);
			default -> throw new PlanilhaRecusada(FORMATO_NAO_ACEITO);
		};
		if (planilha.linhas().isEmpty()) {
			throw new PlanilhaRecusada(textos.semLinhas());
		}
		return planilha;
	}

	private static String extensao(String nome) {
		String n = nome == null ? "" : nome.strip().toLowerCase(Locale.ROOT);
		int ponto = n.lastIndexOf('.');
		return ponto < 0 ? "" : n.substring(ponto + 1);
	}

	// ===== .xlsx =====

	private static Planilha lerXlsx(byte[] conteudo, String abaEscolhida) {
		if (comeca(conteudo, 0xD0, 0xCF, 0x11, 0xE0)) {
			// Pacote OLE2: o .xlsx protegido por senha é guardado assim (ou um .xls renomeado).
			throw new PlanilhaRecusada(NAO_ABRE);
		}
		if (!comeca(conteudo, 0x50, 0x4B, 0x03, 0x04)) {
			throw new PlanilhaRecusada(FORMATO_NAO_ACEITO);
		}
		conferirPacote(conteudo);
		try (ReadableWorkbook livro = new ReadableWorkbook(new ByteArrayInputStream(conteudo),
				new ReadingOptions(true, false))) {
			List<Sheet> abas = livro.getSheets().toList();
			List<String> nomes = abas.stream().map(Sheet::getName).toList();
			if (abaEscolhida != null && !abaEscolhida.isBlank()) {
				Sheet aba = abas.stream()
					.filter(a -> a.getName().equals(abaEscolhida))
					.findFirst()
					.orElseThrow(() -> new PlanilhaRecusada(NAO_ABRE));
				return lerAba(aba, nomes);
			}
			Planilha primeira = null;
			for (Sheet aba : abas) {
				// A aba de instruções do modelo da planilha (060a) só é lida se escolhida: com a aba Dados ainda
				// vazia, a planilha não tem linhas, em vez de importar as instruções.
				if (aba.getName().equals(ModeloDaPlanilha.INSTRUCOES)) {
					continue;
				}
				Planilha lida = lerAba(aba, nomes);
				if (!lida.linhas().isEmpty()) {
					return lida;
				}
				if (primeira == null) {
					primeira = lida;
				}
			}
			if (primeira == null) {
				throw new PlanilhaRecusada(NAO_ABRE);
			}
			return primeira;
		}
		catch (PlanilhaRecusada recusa) {
			throw recusa;
		}
		catch (IOException | RuntimeException naoAbre) {
			throw new PlanilhaRecusada(NAO_ABRE);
		}
	}

	/**
	 * Descompacta cada entrada do diretório central contando os bytes, e para no limite. Também confere
	 * que é uma pasta de trabalho do Excel (e não, por exemplo, um .ods ou um .docx).
	 */
	private static void conferirPacote(byte[] conteudo) {
		Set<String> nomes = new HashSet<>();
		try (ZipFile zip = ZipFile.builder().setSeekableByteChannel(new SeekableInMemoryByteChannel(conteudo)).get()) {
			long total = 0;
			int entradas = 0;
			byte[] buffer = new byte[16 * 1024];
			for (ZipArchiveEntry entrada : Collections.list(zip.getEntries())) {
				if (++entradas > LIMITE_DE_ENTRADAS) {
					throw new PlanilhaRecusada(NAO_ABRE);
				}
				nomes.add(entrada.getName());
				try (InputStream dados = zip.getInputStream(entrada)) {
					int lidos;
					while ((lidos = dados.read(buffer)) > 0) {
						total += lidos;
						if (total > LIMITE_DESCOMPACTADO) {
							throw new PlanilhaRecusada(NAO_ABRE);
						}
					}
				}
			}
		}
		catch (PlanilhaRecusada recusa) {
			throw recusa;
		}
		catch (IOException | RuntimeException naoAbre) {
			throw new PlanilhaRecusada(NAO_ABRE);
		}
		if (!nomes.contains("xl/workbook.xml")) {
			throw new PlanilhaRecusada(FORMATO_NAO_ACEITO);
		}
	}

	private static Planilha lerAba(Sheet aba, List<String> abas) throws IOException {
		List<Celula> cabecalho = null;
		List<LinhaLida> linhas = new ArrayList<>();
		try (Stream<Row> fluxo = aba.openStream()) {
			Iterator<Row> it = fluxo.iterator();
			while (it.hasNext()) {
				Row linha = it.next();
				List<Celula> celulas = new ArrayList<>();
				int colunas = Math.min(linha.getCellCount(), LIMITE_DE_COLUNAS);
				for (int i = 0; i < colunas; i++) {
					celulas.add(celula(linha.getCell(i)));
				}
				if (celulas.stream().allMatch(Celula::vazia)) {
					continue;
				}
				if (cabecalho == null) {
					cabecalho = celulas;
					continue;
				}
				linhas.add(new LinhaLida(linha.getRowNum(), celulas));
				if (linhas.size() > LIMITE_DE_LINHAS) {
					throw new PlanilhaRecusada(LINHAS_DEMAIS);
				}
			}
		}
		return montar(abas, aba.getName(), cabecalho, linhas, LeitorDePlanilha::letraDaColuna);
	}

	private static Celula celula(Cell c) {
		if (c == null) {
			return Celula.VAZIA;
		}
		return switch (c.getType()) {
			case NUMBER -> numero(c, c.asNumber());
			case STRING -> Celula.deTexto(c.asString());
			case BOOLEAN -> Celula.deTexto(Boolean.TRUE.equals(c.asBoolean()) ? "Sim" : "Não");
			case FORMULA -> formula(c);
			case ERROR -> Celula.deTexto(c.getRawValue());
			case EMPTY -> Celula.VAZIA;
		};
	}

	/** Fórmula: vale o valor calculado guardado no arquivo (RN-5). */
	private static Celula formula(Cell c) {
		String guardado = c.getRawValue();
		if (guardado == null || guardado.isEmpty()) {
			return Celula.VAZIA;
		}
		try {
			return numero(c, new BigDecimal(guardado));
		}
		catch (NumberFormatException texto) {
			return Celula.deTexto(guardado);
		}
	}

	private static Celula numero(Cell c, BigDecimal valor) {
		if (valor == null) {
			return Celula.VAZIA;
		}
		if (FormatoDeData.ehData(c.getDataFormatId(), c.getDataFormatString())) {
			LocalDate data = FormatoDeData.deSerial(valor);
			return new Celula(DATA.format(data), null, data);
		}
		BigDecimal n = valor.stripTrailingZeros();
		return new Celula(n.scale() < 0 ? n.setScale(0).toPlainString() : n.toPlainString(), valor, null);
	}

	// ===== CSV =====

	private static Planilha lerCsv(byte[] conteudo) {
		if (comeca(conteudo, 0x50, 0x4B, 0x03, 0x04) || comeca(conteudo, 0xD0, 0xCF, 0x11, 0xE0)
				|| comeca(conteudo, 0x25, 0x50, 0x44, 0x46) || temByteNulo(conteudo)) {
			throw new PlanilhaRecusada(FORMATO_NAO_ACEITO);
		}
		String texto = decodificar(conteudo);
		List<List<String>> registros = Csv.registros(texto);
		List<Celula> cabecalho = null;
		List<LinhaLida> linhas = new ArrayList<>();
		for (int i = 0; i < registros.size(); i++) {
			List<Celula> celulas = registros.get(i)
				.stream()
				.limit(LIMITE_DE_COLUNAS)
				.map(Celula::deTexto)
				.toList();
			if (celulas.stream().allMatch(Celula::vazia)) {
				continue;
			}
			if (cabecalho == null) {
				cabecalho = celulas;
				continue;
			}
			linhas.add(new LinhaLida(i + 1, celulas));
			if (linhas.size() > LIMITE_DE_LINHAS) {
				throw new PlanilhaRecusada(LINHAS_DEMAIS);
			}
		}
		return montar(List.of(), null, cabecalho, linhas, i -> String.valueOf(i + 1));
	}

	/** UTF-8 (com ou sem BOM) ou, se não for UTF-8 válido, Windows-1252 (o "CSV" do Excel no Brasil). */
	static String decodificar(byte[] conteudo) {
		int inicio = comeca(conteudo, 0xEF, 0xBB, 0xBF) ? 3 : 0;
		ByteBuffer dados = ByteBuffer.wrap(conteudo, inicio, conteudo.length - inicio);
		try {
			return StandardCharsets.UTF_8.newDecoder()
				.onMalformedInput(CodingErrorAction.REPORT)
				.onUnmappableCharacter(CodingErrorAction.REPORT)
				.decode(dados)
				.toString();
		}
		catch (CharacterCodingException naoEhUtf8) {
			return new String(conteudo, inicio, conteudo.length - inicio, WINDOWS_1252);
		}
	}

	private static boolean temByteNulo(byte[] conteudo) {
		int ate = Math.min(conteudo.length, 8192);
		for (int i = 0; i < ate; i++) {
			if (conteudo[i] == 0) {
				return true;
			}
		}
		return false;
	}

	// ===== Comum =====

	private static Planilha montar(List<String> abas, String aba, List<Celula> cabecalho, List<LinhaLida> lidas,
			java.util.function.IntFunction<String> nomeDaColuna) {
		if (cabecalho == null) {
			return new Planilha(abas, aba, List.of(), List.of());
		}
		int largura = ultimaComValor(cabecalho);
		for (LinhaLida l : lidas) {
			largura = Math.max(largura, ultimaComValor(l.celulas()));
		}
		List<String> titulos = new ArrayList<>();
		for (int i = 0; i < largura; i++) {
			String titulo = i < cabecalho.size() ? cabecalho.get(i).texto().strip() : "";
			titulos.add(titulo.isEmpty() ? "Coluna " + nomeDaColuna.apply(i) : titulo);
		}
		final int colunas = largura;
		List<LinhaLida> linhas = lidas.stream().map(l -> {
			List<Celula> celulas = new ArrayList<>(l.celulas().subList(0, Math.min(colunas, l.celulas().size())));
			while (celulas.size() < colunas) {
				celulas.add(Celula.VAZIA);
			}
			return new LinhaLida(l.numero(), List.copyOf(celulas));
		}).toList();
		return new Planilha(abas, aba, List.copyOf(titulos), linhas);
	}

	private static int ultimaComValor(List<Celula> celulas) {
		for (int i = celulas.size() - 1; i >= 0; i--) {
			if (!celulas.get(i).vazia()) {
				return i + 1;
			}
		}
		return 0;
	}

	/** A letra do Excel: 0 → A, 25 → Z, 26 → AA. */
	static String letraDaColuna(int indice) {
		StringBuilder letras = new StringBuilder();
		int n = indice + 1;
		while (n > 0) {
			int resto = (n - 1) % 26;
			letras.insert(0, (char) ('A' + resto));
			n = (n - 1) / 26;
		}
		return letras.toString();
	}

	private static boolean comeca(byte[] c, int... assinatura) {
		if (c.length < assinatura.length) {
			return false;
		}
		for (int i = 0; i < assinatura.length; i++) {
			if ((c[i] & 0xFF) != assinatura[i]) {
				return false;
			}
		}
		return true;
	}

}
