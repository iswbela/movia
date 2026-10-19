package br.com.movia.notificacoes.internal;

import java.nio.charset.StandardCharsets;
import java.util.Properties;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailPreparationException;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;

/**
 * Envia o e-mail do resumo pelo servidor SMTP de {@link ConfiguracaoDoEmail} (020, RN-7), em HTML com a
 * alternativa em texto puro. Sem endereço configurado, fica desligado e avisa uma vez, na subida (RN-8).
 */
@Component
class CarteiroDoResumo {

	static final String DESLIGADO = "Resumo diário desligado: servidor de e-mail não configurado.";

	private static final Logger log = LoggerFactory.getLogger(CarteiroDoResumo.class);

	/** Tempo máximo de conexão e de resposta do servidor, para o job não ficar preso. */
	private static final String TEMPO = "15000";

	private final JavaMailSenderImpl servidor;
	private final String remetente;

	CarteiroDoResumo(ConfiguracaoDoEmail config) {
		this.remetente = config.remetente();
		if (!config.configurado()) {
			this.servidor = null;
			log.warn(DESLIGADO);
			return;
		}
		JavaMailSenderImpl s = new JavaMailSenderImpl();
		s.setHost(config.endereco());
		s.setPort(config.porta());
		s.setDefaultEncoding(StandardCharsets.UTF_8.name());
		Properties p = s.getJavaMailProperties();
		boolean comUsuario = config.usuario() != null && !config.usuario().isBlank();
		if (comUsuario) {
			s.setUsername(config.usuario());
			s.setPassword(config.senha());
		}
		p.put("mail.smtp.auth", String.valueOf(comUsuario));
		p.put("mail.smtp.connectiontimeout", TEMPO);
		p.put("mail.smtp.timeout", TEMPO);
		p.put("mail.smtp.writetimeout", TEMPO);
		switch (config.seguranca()) {
			case "starttls" -> {
				p.put("mail.smtp.starttls.enable", "true");
				p.put("mail.smtp.starttls.required", "true");
			}
			case "ssl" -> p.put("mail.smtp.ssl.enable", "true");
			default -> {
			}
		}
		this.servidor = s;
		log.info("Resumo diário ligado: servidor de e-mail {}:{} ({}).", config.endereco(), config.porta(),
				config.seguranca());
	}

	boolean ligado() {
		return servidor != null;
	}

	/**
	 * @throws org.springframework.mail.MailException se o servidor recusar ou estiver fora do ar
	 */
	void enviar(String para, MensagemDoResumo.Mensagem mensagem) {
		if (servidor == null) {
			throw new IllegalStateException(DESLIGADO);
		}
		MimeMessage mime = servidor.createMimeMessage();
		try {
			MimeMessageHelper m = new MimeMessageHelper(mime, true, StandardCharsets.UTF_8.name());
			m.setFrom(remetente);
			m.setTo(para);
			m.setSubject(mensagem.assunto());
			m.setText(mensagem.texto(), mensagem.html());
		}
		catch (MessagingException e) {
			throw new MailPreparationException("Não foi possível montar o e-mail do resumo", e);
		}
		servidor.send(mime);
	}

}
