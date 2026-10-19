package br.com.movia.teste;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import jakarta.mail.BodyPart;
import jakarta.mail.MessagingException;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;

import org.springframework.test.context.DynamicPropertyRegistry;

import com.icegreen.greenmail.store.FolderException;
import com.icegreen.greenmail.util.GreenMail;
import com.icegreen.greenmail.util.ServerSetup;

/**
 * Servidor SMTP em memória dos testes do resumo diário (020): guarda as mensagens recebidas e não entrega a
 * ninguém, então nenhum e-mail sai da máquina. Escuta só no 127.0.0.1, numa porta livre escolhida na subida, e pode
 * ser desligado e religado na mesma porta (o "SMTP fora do ar" do CA-6).
 */
public final class CorreioDeTeste {

	private final int porta;
	private GreenMail servidor;

	public CorreioDeTeste() {
		try (ServerSocket livre = new ServerSocket(0, 1, InetAddress.getByName("127.0.0.1"))) {
			this.porta = livre.getLocalPort();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		ligar();
	}

	/** O resumo ligado neste servidor, sem senha nem TLS. */
	public void registrar(DynamicPropertyRegistry registro) {
		registro.add("movia.email.endereco", () -> "127.0.0.1");
		registro.add("movia.email.porta", () -> porta);
		registro.add("movia.email.seguranca", () -> "nenhuma");
		registro.add("movia.email.remetente", () -> "Movia <nao-responda@exemplo.com.br>");
		registro.add("movia.resumo.endereco-do-front", () -> "http://movia.teste");
	}

	public synchronized void desligar() {
		if (servidor != null) {
			servidor.stop();
			servidor = null;
		}
	}

	public synchronized void ligar() {
		if (servidor == null) {
			servidor = new GreenMail(new ServerSetup(porta, "127.0.0.1", ServerSetup.PROTOCOL_SMTP));
			servidor.start();
		}
	}

	public synchronized void limpar() {
		ligar();
		try {
			servidor.purgeEmailFromAllMailboxes();
		}
		catch (FolderException e) {
			throw new IllegalStateException(e);
		}
	}

	public synchronized List<Recebido> recebidos() {
		ligar();
		List<Recebido> todos = new ArrayList<>();
		for (MimeMessage m : servidor.getReceivedMessages()) {
			todos.add(Recebido.de(m));
		}
		return todos;
	}

	/** Uma mensagem recebida: o destinatário, o assunto, o texto puro e o HTML. */
	public record Recebido(String para, String assunto, String texto, String html) {

		static Recebido de(MimeMessage m) {
			try {
				String para = Arrays.stream(m.getAllRecipients())
					.map(a -> ((InternetAddress) a).getAddress())
					.findFirst()
					.orElse("");
				StringBuilder texto = new StringBuilder();
				StringBuilder html = new StringBuilder();
				partes(m, texto, html);
				return new Recebido(para, m.getSubject(), texto.toString().replace("\r\n", "\n"), html.toString());
			}
			catch (MessagingException | IOException e) {
				throw new IllegalStateException(e);
			}
		}

		private static void partes(Part p, StringBuilder texto, StringBuilder html)
				throws MessagingException, IOException {
			if (p.isMimeType("text/plain")) {
				texto.append((String) p.getContent());
			}
			else if (p.isMimeType("text/html")) {
				html.append((String) p.getContent());
			}
			else if (p.isMimeType("multipart/*")) {
				Multipart mp = (Multipart) p.getContent();
				for (int i = 0; i < mp.getCount(); i++) {
					BodyPart parte = mp.getBodyPart(i);
					partes(parte, texto, html);
				}
			}
		}

	}

}
