package br.com.movia.notificacoes.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.movia.inicio.ContribuicaoDoInicio.Severidade;
import br.com.movia.inicio.FotografiaDoInicio.Fotografia;
import br.com.movia.inicio.FotografiaDoInicio.ItemDaFotografia;
import br.com.movia.inicio.FotografiaDoInicio.LinhaDaFotografia;
import br.com.movia.inicio.LugaresDoInicio;

/** Os textos do resumo, sem banco (020, RN-7 e RN-11; CA-1 e CA-8). */
class MensagemDoResumoTest {

	static final MensagemDoResumo.Cabecalho TERCA = new MensagemDoResumo.Cabecalho("Irmãos Lessa",
			LocalDate.of(2026, 10, 6), LocalTime.of(5, 0));
	static final List<LinhaDaFotografia> HOJE = List.of(
			new LinhaDaFotografia(LugaresDoInicio.VIAGENS_DE_HOJE, "Viagens de hoje", "0 de 53 feitas · 0 em andamento"),
			new LinhaDaFotografia(LugaresDoInicio.FROTA, "Frota", "15 de 18 prontos · 3 parados"),
			new LinhaDaFotografia(LugaresDoInicio.VENCIMENTOS, "Vencimentos", "4 vencidos · 5 vencem em até 15 dias"));
	static final String LINK = "http://localhost:4200/resumo/codigo";

	static ItemDaFotografia item(String texto) {
		return new ItemDaFotografia("Bloqueante · documento", texto, Severidade.BLOQUEANTE);
	}

	@Test
	void ca1_assuntoSaudacaoAcoesERodape() {
		MensagemDoResumo.Mensagem m = MensagemDoResumo.montar("Sr. Lessa", TERCA,
				new Fotografia("Irmãos Lessa", List.of(item("Ônibus 1011 está parado.")), HOJE), LINK,
				"http://localhost:4200/inicio");

		assertThat(m.assunto()).isEqualTo("Resumo de terça, 06/10 — Irmãos Lessa");
		assertThat(m.texto()).startsWith("Bom dia, Sr. Lessa!\n\nResumo de terça, 06/10/2026, às 05:00.\n\nPrecisa de você agora\n"
				+ "• Ônibus 1011 está parado. (Bloqueante · documento)\n\nHoje\n• Viagens de hoje: 0 de 53 feitas");
		assertThat(m.texto()).contains("Abrir o Início: http://localhost:4200/inicio", "Ver no navegador: " + LINK,
				"Compartilhar no WhatsApp: " + m.whatsapp(), "Este link vale até 23:59 de hoje.");
		assertThat(m.html()).contains("Bom dia, Sr. Lessa!", "href=\"" + LINK + "\"", ">Compartilhar no WhatsApp</a>");
	}

	@Test
	void rn4_semItens_nadaPrecisaDeVoce_eOHtmlEscapaOTexto() {
		MensagemDoResumo.Mensagem m = MensagemDoResumo.montar("<b>Ana</b>", TERCA,
				new Fotografia("Irmãos Lessa", List.of(), HOJE), LINK, "http://localhost:4200/inicio");

		assertThat(m.texto()).contains("Precisa de você agora\nNada precisa de você agora.\n");
		assertThat(m.html()).contains("&lt;b&gt;Ana&lt;/b&gt;").doesNotContain("<b>Ana</b>");
		assertThat(texto(m.whatsapp())).contains("\n• Nada precisa de você agora.\n");
	}

	@Test
	void ca8_whatsappSemNumero_comAte3Itens_eMaisN_ViagensFrota_eOLink() {
		Fotografia cinco = new Fotografia("Irmãos Lessa",
				List.of(item("um."), item("dois."), item("três."), item("quatro."), item("cinco.")), HOJE);

		String link = MensagemDoResumo.whatsapp(MensagemDoResumo.textoDoWhatsapp(TERCA, cinco, LINK));

		assertThat(link).startsWith("https://wa.me/?text=").doesNotContain("+");
		assertThat(texto(link)).isEqualTo("""
				*Irmãos Lessa — resumo de terça, 06/10 (05:00)*
				• um.
				• dois.
				• três.
				• e mais 2 pontos de atenção
				• Viagens de hoje: 0 de 53 feitas · 0 em andamento
				• Frota: 15 de 18 prontos · 3 parados
				Ver o resumo completo (vale até 23:59 de hoje): http://localhost:4200/resumo/codigo""");
		Fotografia quatro = new Fotografia("Irmãos Lessa", cinco.precisaDeVoce().subList(0, 4), HOJE);
		assertThat(MensagemDoResumo.textoDoWhatsapp(TERCA, quatro, LINK)).contains("• e mais 1 ponto de atenção\n");
		Fotografia tres = new Fotografia("Irmãos Lessa", cinco.precisaDeVoce().subList(0, 3), HOJE);
		assertThat(MensagemDoResumo.textoDoWhatsapp(TERCA, tres, LINK)).doesNotContain("e mais");
	}

	@Test
	void rn8_emailMascarado_eDiasDaSemana() {
		assertThat(MensagemDoResumo.mascarar("diretor.lessa@exemplo.com.br")).isEqualTo("di***@exemplo.com.br");
		assertThat(MensagemDoResumo.mascarar("a@exemplo.com.br")).isEqualTo("a***@exemplo.com.br");
		assertThat(MensagemDoResumo.mascarar(null)).isEqualTo("***");
		assertThat(List.of(4, 5, 6, 7, 8, 9, 10).stream().map(d -> MensagemDoResumo.diaDaSemana(LocalDate.of(2026, 10, d))))
			.containsExactly("domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado");
	}

	private static String texto(String whatsapp) {
		return URLDecoder.decode(whatsapp.substring("https://wa.me/?text=".length()), StandardCharsets.UTF_8);
	}

}
