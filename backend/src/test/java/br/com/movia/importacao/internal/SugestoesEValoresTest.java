package br.com.movia.importacao.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.movia.importacao.Celula;
import br.com.movia.importacao.ImportadorDePlanilha.Campo;
import br.com.movia.importacao.ImportadorDePlanilha.LinhaConferida;
import br.com.movia.importacao.ImportadorDePlanilha.Situacao;
import br.com.movia.importacao.ValoresDaPlanilha;

/** Sugestão de colunas (RN-10), leitura dos valores (RN-12) e a assinatura da conferência (RN-19), sem banco. */
class SugestoesEValoresTest {

	static final List<Campo> CAMPOS = List.of(new Campo("prefixo", "Prefixo", "Ônibus", true,
			List.of("prefixo", "nº do carro", "número do carro", "carro")),
			new Campo("placa", "Placa", "Ônibus", true, List.of("placa")),
			new Campo("kmAtual", "Km atual", "Ônibus", false, List.of("km", "km atual", "quilometragem", "hodômetro")),
			new Campo("validade:crlv", "Validade: CRLV", "Documentos", false,
					List.of("CRLV", "vencimento CRLV", "validade CRLV", "venc. CRLV")),
			new Campo("validade:afericao", "Validade: Aferição do cronotacógrafo", "Documentos", false,
					List.of("Aferição do cronotacógrafo", "vencimento Aferição do cronotacógrafo",
							"validade Aferição do cronotacógrafo", "venc. Aferição do cronotacógrafo")));

	@Test
	void ca6_sugereSemDiferenciarMaiusculasAcentosEEspacos_eSoAPrimeiraColunaLevaOCampo() {
		List<String> sugestoes = ServicoDeImportacao.sugerir(List.of("  PREFIXO ", "Placa", "Placa antiga", "Hodometro",
				"Vencimento CRLV", "Seguro", "Observação", "Validade Afericao do Cronotacografo", "Nº do carro"), CAMPOS);

		assertThat(sugestoes).containsExactly("prefixo", "placa", null, "kmAtual", "validade:crlv", null, null,
				"validade:afericao", null);
	}

	@Test
	void ca13_valoresAceitos() {
		assertThat(ValoresDaPlanilha.codigo(new Celula("1030", new BigDecimal("1030.0"), null))).isEqualTo("1030");
		assertThat(ValoresDaPlanilha.codigo(Celula.deTexto("1009,0"))).isEqualTo("1009");
		assertThat(ValoresDaPlanilha.inteiroComMilhar(Celula.deTexto("12.430"))).contains(12430L);
		assertThat(ValoresDaPlanilha.inteiroComMilhar(Celula.deTexto("12430"))).contains(12430L);
		assertThat(ValoresDaPlanilha.inteiro(Celula.deTexto("12.430"))).isEmpty();
		assertThat(ValoresDaPlanilha.inteiro(Celula.deTexto("46,5"))).isEmpty();
		assertThat(ValoresDaPlanilha.inteiro(new Celula("46.5", new BigDecimal("46.5"), null))).isEmpty();
		for (String sim : List.of("sim", "S", "com", "x", "SIM")) {
			assertThat(ValoresDaPlanilha.simOuNao(Celula.deTexto(sim))).as(sim).contains(true);
		}
		for (String nao : List.of("não", "nao", "N", "sem")) {
			assertThat(ValoresDaPlanilha.simOuNao(Celula.deTexto(nao))).as(nao).contains(false);
		}
		assertThat(ValoresDaPlanilha.simOuNao(Celula.deTexto("talvez"))).isEmpty();
		LocalDate d = LocalDate.of(2027, 3, 10);
		assertThat(ValoresDaPlanilha.data(new Celula("10/03/2027", null, d))).contains(d);
		assertThat(ValoresDaPlanilha.data(Celula.deTexto("10/03/2027"))).contains(d);
		assertThat(ValoresDaPlanilha.data(Celula.deTexto("10/03/27"))).contains(d);
		assertThat(ValoresDaPlanilha.data(Celula.deTexto("2027-03-10"))).contains(d);
		assertThat(ValoresDaPlanilha.data(Celula.deTexto("31/02/2027"))).isEmpty();
		assertThat(ValoresDaPlanilha.data(Celula.deTexto("2027-02-31"))).isEmpty();
		assertThat(ValoresDaPlanilha.data(Celula.deTexto("amanhã"))).isEmpty();
	}

	@Test
	void ca17_aAssinaturaMudaQuandoUmaLinhaMuda() {
		LinhaConferida novo = new LinhaConferida(18, List.of("1020", "RTB5F12"), Situacao.NOVO,
				List.of("Sem data: licença de fretamento"), java.util.Set.of("sem_data"));
		LinhaConferida ja = new LinhaConferida(18, List.of("1020", "RTB5F12"), Situacao.JA_CADASTRADO,
				List.of("Já cadastrado, sem mudança."), java.util.Set.of());

		assertThat(ServicoDeImportacao.assinatura(List.of(novo))).isEqualTo(ServicoDeImportacao.assinatura(List.of(novo)))
			.isNotEqualTo(ServicoDeImportacao.assinatura(List.of(ja)));
	}

	@Test
	void rn20_nomeDoArquivoSemCaminhoEAte120Caracteres() {
		assertThat(ServicoDeImportacao.nomeLimpo("C:\\planilhas\\frota-lessa-exemplo.xlsx"))
			.isEqualTo("frota-lessa-exemplo.xlsx");
		assertThat(ServicoDeImportacao.nomeLimpo("a".repeat(200) + ".xlsx")).hasSize(120);
	}

}
