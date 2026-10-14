package br.com.movia.notificacoes.internal;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.stereotype.Component;

/**
 * O código do link público do resumo (020, RN-9): a empresa, a fotografia e a hora em que expira, seguidos da
 * assinatura HMAC-SHA256 dessas três com o segredo {@code MOVIA_RESUMO_SEGREDO}, tudo em Base64 para endereço
 * (96 caracteres, sem sobra de bits: mudar qualquer caractere muda os bytes). Não tem nome, e-mail nem dado legível
 * da empresa. A empresa da consulta vem só daqui, depois de a assinatura conferir.
 */
@Component
class CodigoDoLink {

	/** Separa esta assinatura de qualquer outro uso do mesmo segredo. */
	private static final byte[] CONTEXTO = "movia-resumo-diario-v1".getBytes(StandardCharsets.UTF_8);
	private static final int CARGA = 16 + 16 + 8;
	private static final int ASSINATURA = 32;
	static final int TAMANHO = (CARGA + ASSINATURA) / 3 * 4;

	private static final Base64.Encoder CODIFICAR = Base64.getUrlEncoder().withoutPadding();
	private static final Base64.Decoder DECODIFICAR = Base64.getUrlDecoder();

	/** O que o código diz, depois de conferido. */
	record Conferido(UUID empresa, UUID fotografia, Instant expiraEm) {
	}

	private final SecretKeySpec chave;

	CodigoDoLink(ConfiguracaoDoResumo config) {
		this.chave = new SecretKeySpec(config.segredo().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
	}

	String gerar(UUID empresa, UUID fotografia, Instant expiraEm) {
		ByteBuffer carga = ByteBuffer.allocate(CARGA);
		carga.putLong(empresa.getMostSignificantBits()).putLong(empresa.getLeastSignificantBits());
		carga.putLong(fotografia.getMostSignificantBits()).putLong(fotografia.getLeastSignificantBits());
		carga.putLong(expiraEm.getEpochSecond());
		byte[] tudo = ByteBuffer.allocate(CARGA + ASSINATURA).put(carga.array()).put(assinar(carga.array())).array();
		return CODIFICAR.encodeToString(tudo);
	}

	/** Vazio para código mal formado, adulterado ou assinado com outro segredo: a mesma resposta para todos. */
	Optional<Conferido> conferir(String codigo) {
		if (codigo == null || codigo.length() != TAMANHO || !codigo.matches("[A-Za-z0-9_-]+")) {
			return Optional.empty();
		}
		byte[] tudo = DECODIFICAR.decode(codigo);
		if (tudo.length != CARGA + ASSINATURA || !CODIFICAR.encodeToString(tudo).equals(codigo)) {
			return Optional.empty();
		}
		byte[] carga = new byte[CARGA];
		byte[] assinatura = new byte[ASSINATURA];
		System.arraycopy(tudo, 0, carga, 0, CARGA);
		System.arraycopy(tudo, CARGA, assinatura, 0, ASSINATURA);
		if (!MessageDigest.isEqual(assinar(carga), assinatura)) {
			return Optional.empty();
		}
		ByteBuffer b = ByteBuffer.wrap(carga);
		UUID empresa = new UUID(b.getLong(), b.getLong());
		UUID fotografia = new UUID(b.getLong(), b.getLong());
		return Optional.of(new Conferido(empresa, fotografia, Instant.ofEpochSecond(b.getLong())));
	}

	private byte[] assinar(byte[] carga) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(chave);
			mac.update(CONTEXTO);
			return mac.doFinal(carga);
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException("HMAC-SHA256 indisponível", e);
		}
	}

}
