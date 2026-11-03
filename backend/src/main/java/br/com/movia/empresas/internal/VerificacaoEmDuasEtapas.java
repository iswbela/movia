package br.com.movia.empresas.internal;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import io.nayuki.qrcodegen.QrCode;

/**
 * Verificação em duas etapas com o código de 6 dígitos de um aplicativo autenticador (SCRUM-7): TOTP da RFC 6238,
 * com HMAC-SHA1 e passos de 30 s, o padrão que o Google Authenticator, o Microsoft Authenticator e similares leem
 * do QR code. O cadastro fica nas funções privilegiadas da migração V80.
 */
@Component
class VerificacaoEmDuasEtapas {

	static final int PASSO_EM_SEGUNDOS = 30;

	/** Aceita o código do passo anterior e do seguinte, para relógios um pouco fora de hora. */
	private static final int TOLERANCIA_EM_PASSOS = 1;

	private static final String EMISSOR = "Movia";

	private static final String BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

	private final JdbcClient jdbc;
	private final SecureRandom aleatorio = new SecureRandom();

	VerificacaoEmDuasEtapas(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** O segredo cadastrado pela conta, vazio se ela não tem a verificação. */
	Optional<String> segredo(UUID usuarioId) {
		return jdbc.sql("select s from (select movia.segredo_de_dois_fatores(?) as s) d where s is not null")
			.param(usuarioId)
			.query(String.class)
			.optional();
	}

	/** Grava o cadastro confirmado no passo {@code passo}; falso se a conta já tinha um. */
	boolean cadastrar(UUID usuarioId, String segredo, long passo) {
		return jdbc.sql("select movia.cadastrar_dois_fatores(?, ?, ?)")
			.params(usuarioId, segredo, passo)
			.query(Boolean.class)
			.single();
	}

	/** Gasta o passo do código: falso se ele, ou um mais novo, já foi usado. */
	boolean usarPasso(UUID usuarioId, long passo) {
		return jdbc.sql("select movia.usar_passo_de_dois_fatores(?, ?)")
			.params(usuarioId, passo)
			.query(Boolean.class)
			.single();
	}

	/** Segredo novo de 160 bits, em Base32, como o aplicativo espera na chave digitada. */
	String novoSegredo() {
		byte[] bytes = new byte[20];
		aleatorio.nextBytes(bytes);
		return base32(bytes);
	}

	/** O endereço {@code otpauth://} que o aplicativo lê do QR code. */
	static String endereco(String segredo, String conta) {
		String rotulo = codificar(EMISSOR + ":" + conta);
		return "otpauth://totp/" + rotulo + "?secret=" + segredo + "&issuer=" + codificar(EMISSOR)
				+ "&algorithm=SHA1&digits=6&period=" + PASSO_EM_SEGUNDOS;
	}

	/** O QR code do endereço como imagem SVG em {@code data:}, para a tela mostrar sem outra chamada. */
	static String qrCode(String endereco) {
		QrCode qr = QrCode.encodeText(endereco, QrCode.Ecc.MEDIUM);
		int margem = 4;
		int lado = qr.size + margem * 2;
		StringBuilder caminho = new StringBuilder();
		for (int y = 0; y < qr.size; y++) {
			for (int x = 0; x < qr.size; x++) {
				if (qr.getModule(x, y)) {
					caminho.append('M').append(x + margem).append(',').append(y + margem).append("h1v1h-1z");
				}
			}
		}
		String svg = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 " + lado + " " + lado
				+ "\" shape-rendering=\"crispEdges\"><rect width=\"100%\" height=\"100%\" fill=\"#fff\"/><path d=\""
				+ caminho + "\" fill=\"#000\"/></svg>";
		return "data:image/svg+xml;base64," + Base64.getEncoder().encodeToString(svg.getBytes(StandardCharsets.UTF_8));
	}

	/** O passo de 30 s de um instante. */
	static long passo(Instant instante) {
		return Math.floorDiv(instante.getEpochSecond(), PASSO_EM_SEGUNDOS);
	}

	/**
	 * O passo em que o código confere com o segredo, perto de {@code agora}; vazio se não confere. Espaços no código
	 * são ignorados ("123 456").
	 */
	static OptionalLong conferir(String segredo, String codigo, Instant agora) {
		String digitos = codigo == null ? "" : codigo.replace(" ", "");
		if (!digitos.matches("\\d{6}")) {
			return OptionalLong.empty();
		}
		long atual = passo(agora);
		for (long p = atual - TOLERANCIA_EM_PASSOS; p <= atual + TOLERANCIA_EM_PASSOS; p++) {
			if (MessageDigest.isEqual(codigo(segredo, p).getBytes(StandardCharsets.US_ASCII),
					digitos.getBytes(StandardCharsets.US_ASCII))) {
				return OptionalLong.of(p);
			}
		}
		return OptionalLong.empty();
	}

	/** O código de 6 dígitos do segredo num passo (RFC 4226, seção 5.3). */
	static String codigo(String segredo, long passo) {
		try {
			Mac mac = Mac.getInstance("HmacSHA1");
			mac.init(new SecretKeySpec(decodificarBase32(segredo), "HmacSHA1"));
			byte[] hash = mac.doFinal(java.nio.ByteBuffer.allocate(8).putLong(passo).array());
			int inicio = hash[hash.length - 1] & 0x0f;
			int valor = ((hash[inicio] & 0x7f) << 24) | ((hash[inicio + 1] & 0xff) << 16)
					| ((hash[inicio + 2] & 0xff) << 8) | (hash[inicio + 3] & 0xff);
			return String.format("%06d", valor % 1_000_000);
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException("HmacSHA1 indisponível", e);
		}
	}

	static String base32(byte[] bytes) {
		StringBuilder s = new StringBuilder();
		int buffer = 0;
		int bits = 0;
		for (byte b : bytes) {
			buffer = (buffer << 8) | (b & 0xff);
			bits += 8;
			while (bits >= 5) {
				s.append(BASE32.charAt((buffer >> (bits - 5)) & 31));
				bits -= 5;
			}
		}
		if (bits > 0) {
			s.append(BASE32.charAt((buffer << (5 - bits)) & 31));
		}
		return s.toString();
	}

	static byte[] decodificarBase32(String texto) {
		String limpo = texto.replace("=", "").replace(" ", "").toUpperCase();
		byte[] saida = new byte[limpo.length() * 5 / 8];
		int buffer = 0;
		int bits = 0;
		int i = 0;
		for (char c : limpo.toCharArray()) {
			int valor = BASE32.indexOf(c);
			if (valor < 0) {
				throw new IllegalArgumentException("Segredo fora do Base32");
			}
			buffer = (buffer << 5) | valor;
			bits += 5;
			if (bits >= 8) {
				saida[i++] = (byte) (buffer >> (bits - 8));
				bits -= 8;
			}
		}
		return saida;
	}

	private static String codificar(String texto) {
		return URLEncoder.encode(texto, StandardCharsets.UTF_8).replace("+", "%20");
	}

}
