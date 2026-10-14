package br.com.movia.notificacoes.internal;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

import br.com.movia.inicio.FotografiaDoInicio.Fotografia;
import br.com.movia.inicio.FotografiaDoInicio.ItemDaFotografia;
import br.com.movia.inicio.FotografiaDoInicio.LinhaDaFotografia;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Os textos do resumo, sem banco (020): o e-mail em HTML e em texto puro (RN-7) e o texto do WhatsApp com o link
 * {@code wa.me} sem número (RN-11). Tudo sai da fotografia, que já vem sem dado sensível (RN-6).
 */
final class MensagemDoResumo {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	static final String NADA = "Nada precisa de você agora.";
	static final String RODAPE_SAIR = "Não quer mais receber? No Movia, abra o menu com o seu nome e desligue "
			+ "'Resumo diário por e-mail'.";
	static final String RODAPE_VALIDADE = "Este link vale até 23:59 de hoje.";
	/** Quantos itens de "Precisa de você agora" vão no texto do WhatsApp (RN-11). */
	static final int ITENS_NO_WHATSAPP = 3;
	/** As linhas de "Hoje" que vão no WhatsApp: Viagens de hoje e Frota (RN-11). */
	static final List<String> LINHAS_NO_WHATSAPP = List.of(LugaresDoInicio.VIAGENS_DE_HOJE, LugaresDoInicio.FROTA);

	private static final DateTimeFormatter DIA_E_MES = DateTimeFormatter.ofPattern("dd/MM");
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	/** O e-mail pronto e o link do WhatsApp que vai nele. */
	record Mensagem(String assunto, String texto, String html, String whatsapp) {
	}

	/** O que identifica o resumo: a empresa, o dia e a hora em que a fotografia foi gerada. */
	record Cabecalho(String empresa, LocalDate dia, LocalTime geradoAs) {

		/** "terça, 06/10/2026". */
		String diaPorExtenso() {
			return diaDaSemana(dia) + ", " + DATA.format(dia);
		}

		String hora() {
			return HORA.format(geradoAs);
		}

	}

	private MensagemDoResumo() {
	}

	/**
	 * @param nome nome da conta de quem recebe ("Sr. Lessa")
	 * @param linkPublico {@code <frontend>/resumo/<código>}
	 * @param linkDoInicio {@code <frontend>/inicio}
	 */
	static Mensagem montar(String nome, Cabecalho c, Fotografia f, String linkPublico, String linkDoInicio) {
		String assunto = "Resumo de " + diaDaSemana(c.dia()) + ", " + DIA_E_MES.format(c.dia()) + " — " + c.empresa();
		String whatsapp = whatsapp(textoDoWhatsapp(c, f, linkPublico));
		String abertura = "Resumo de " + c.diaPorExtenso() + ", às " + c.hora() + ".";

		StringBuilder t = new StringBuilder();
		t.append("Bom dia, ").append(nome).append("!\n\n").append(abertura).append("\n\n");
		t.append("Precisa de você agora\n");
		if (f.precisaDeVoce().isEmpty()) {
			t.append(NADA).append('\n');
		}
		for (ItemDaFotografia i : f.precisaDeVoce()) {
			t.append("• ").append(i.texto()).append(" (").append(i.rotulo()).append(")\n");
		}
		t.append("\nHoje\n");
		for (LinhaDaFotografia l : f.hoje()) {
			t.append("• ").append(l.titulo()).append(": ").append(l.texto()).append('\n');
		}
		t.append("\nAbrir o Início: ").append(linkDoInicio).append('\n');
		t.append("Ver no navegador: ").append(linkPublico).append('\n');
		t.append("Compartilhar no WhatsApp: ").append(whatsapp).append("\n\n");
		t.append(RODAPE_VALIDADE).append('\n');
		t.append(RODAPE_SAIR).append(' ').append(linkDoInicio).append('\n');

		return new Mensagem(assunto, t.toString(), html(nome, abertura, f, linkPublico, linkDoInicio, whatsapp),
				whatsapp);
	}

	/**
	 * O texto do WhatsApp (RN-11): o cabeçalho em negrito, até 3 itens, "e mais N pontos de atenção", as linhas de
	 * Viagens de hoje e de Frota, e o link público.
	 */
	static String textoDoWhatsapp(Cabecalho c, Fotografia f, String linkPublico) {
		StringBuilder t = new StringBuilder();
		t.append('*').append(c.empresa()).append(" — resumo de ").append(diaDaSemana(c.dia())).append(", ")
			.append(DIA_E_MES.format(c.dia())).append(" (").append(c.hora()).append(")*\n");
		List<ItemDaFotografia> itens = f.precisaDeVoce();
		if (itens.isEmpty()) {
			t.append("• ").append(NADA).append('\n');
		}
		itens.stream().limit(ITENS_NO_WHATSAPP).forEach(i -> t.append("• ").append(i.texto()).append('\n'));
		int resto = itens.size() - ITENS_NO_WHATSAPP;
		if (resto > 0) {
			t.append("• e mais ").append(resto).append(resto == 1 ? " ponto de atenção" : " pontos de atenção")
				.append('\n');
		}
		f.hoje()
			.stream()
			.filter(l -> LINHAS_NO_WHATSAPP.contains(l.chave()))
			.forEach(l -> t.append("• ").append(l.titulo()).append(": ").append(l.texto()).append('\n'));
		t.append("Ver o resumo completo (vale até 23:59 de hoje): ").append(linkPublico);
		return t.toString();
	}

	/** {@code https://wa.me/?text=…}, sem número: a pessoa escolhe o contato ou o grupo (espaço = %20). */
	static String whatsapp(String texto) {
		return "https://wa.me/?text=" + URLEncoder.encode(texto, StandardCharsets.UTF_8).replace("+", "%20");
	}

	/** "terça", "sábado": o dia da semana por extenso, em minúsculas, sem "-feira". */
	static String diaDaSemana(LocalDate dia) {
		return switch (dia.getDayOfWeek()) {
			case MONDAY -> "segunda";
			case TUESDAY -> "terça";
			case WEDNESDAY -> "quarta";
			case THURSDAY -> "quinta";
			case FRIDAY -> "sexta";
			case SATURDAY -> "sábado";
			case SUNDAY -> "domingo";
		};
	}

	/** "di***@exemplo.com.br": o e-mail no log, sem a pessoa (RN-8). */
	static String mascarar(String email) {
		if (email == null || email.indexOf('@') < 0) {
			return "***";
		}
		int arroba = email.indexOf('@');
		String inicio = email.substring(0, Math.min(2, arroba));
		return inicio + "***" + email.substring(arroba);
	}

	// --- HTML ---

	private static String html(String nome, String abertura, Fotografia f, String linkPublico, String linkDoInicio,
			String whatsapp) {
		StringBuilder h = new StringBuilder();
		h.append("<!DOCTYPE html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">")
			.append("<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"></head>")
			.append("<body style=\"margin:0;padding:0;background:#f4f5f7;\">")
			.append("<div style=\"max-width:600px;margin:0 auto;padding:24px 16px;")
			.append("font-family:Poppins,Arial,Helvetica,sans-serif;color:#1a202b;font-size:15px;line-height:1.5;\">")
			.append("<div style=\"background:#ffffff;border-radius:16px;padding:24px;\">");
		h.append("<p style=\"margin:0 0 4px;font-size:20px;font-weight:600;\">Bom dia, ").append(esc(nome))
			.append("!</p>");
		h.append("<p style=\"margin:0 0 20px;color:#5b6472;\">").append(esc(abertura)).append("</p>");

		h.append("<h2 style=\"margin:0 0 8px;font-size:16px;\">Precisa de você agora</h2>");
		if (f.precisaDeVoce().isEmpty()) {
			h.append("<p style=\"margin:0 0 20px;\">").append(NADA).append("</p>");
		}
		else {
			h.append("<ul style=\"margin:0 0 20px;padding:0;list-style:none;\">");
			for (ItemDaFotografia i : f.precisaDeVoce()) {
				h.append("<li style=\"margin:0 0 10px;padding:10px 12px;border-left:4px solid ")
					.append(cor(i))
					.append(";background:#f7f8fa;border-radius:8px;\">")
					.append("<span style=\"display:block;font-size:14px;color:#5b6472;\">")
					.append(esc(i.rotulo()))
					.append("</span>")
					.append(esc(i.texto()))
					.append("</li>");
			}
			h.append("</ul>");
		}

		h.append("<h2 style=\"margin:0 0 8px;font-size:16px;\">Hoje</h2>");
		h.append("<ul style=\"margin:0 0 24px;padding:0 0 0 18px;\">");
		for (LinhaDaFotografia l : f.hoje()) {
			h.append("<li style=\"margin:0 0 6px;\"><strong>").append(esc(l.titulo())).append(":</strong> ")
				.append(esc(l.texto())).append("</li>");
		}
		h.append("</ul>");

		h.append("<p style=\"margin:0 0 24px;\">");
		botao(h, "Abrir o Início", linkDoInicio, "#e11d2e", "#ffffff");
		botao(h, "Ver no navegador", linkPublico, "#f1f2f4", "#1a202b");
		botao(h, "Compartilhar no WhatsApp", whatsapp, "#f1f2f4", "#1a202b");
		h.append("</p>");

		h.append("<p style=\"margin:0 0 8px;font-size:14px;color:#5b6472;\">").append(RODAPE_VALIDADE).append("</p>");
		h.append("<p style=\"margin:0;font-size:14px;color:#5b6472;\">")
			.append(esc(RODAPE_SAIR))
			.append(" <a href=\"")
			.append(esc(linkDoInicio))
			.append("\" style=\"color:#c8152a;\">Abrir o Movia</a></p>");
		h.append("</div></div></body></html>");
		return h.toString();
	}

	private static void botao(StringBuilder h, String texto, String link, String fundo, String cor) {
		h.append("<a href=\"")
			.append(esc(link))
			.append("\" style=\"display:inline-block;margin:0 8px 8px 0;padding:10px 16px;border-radius:10px;")
			.append("background:")
			.append(fundo)
			.append(";color:")
			.append(cor)
			.append(";font-weight:600;text-decoration:none;\">")
			.append(esc(texto))
			.append("</a>");
	}

	private static String cor(ItemDaFotografia i) {
		return switch (i.severidade()) {
			case BLOQUEANTE -> "#e11d2e";
			case CRITICO -> "#e0702a";
			case ATENCAO -> "#d4a106";
			default -> "#9aa1ac";
		};
	}

	static String esc(String texto) {
		if (texto == null) {
			return "";
		}
		StringBuilder s = new StringBuilder(texto.length());
		for (char ch : texto.toCharArray()) {
			switch (ch) {
				case '<' -> s.append("&lt;");
				case '>' -> s.append("&gt;");
				case '&' -> s.append("&amp;");
				case '"' -> s.append("&quot;");
				case '\'' -> s.append("&#39;");
				default -> s.append(ch);
			}
		}
		return s.toString();
	}

}
