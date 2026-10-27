package br.com.movia.notificacoes.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/**
 * O código do link público (020, RN-9; CA-7 e CA-9), sem banco: confere o próprio código, recusa qualquer caractere
 * trocado, o código de outro segredo e a empresa trocada sem refazer a assinatura, e não tem nada legível.
 */
class CodigoDoLinkTest {

	static final UUID EMPRESA = UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000001");
	static final UUID OUTRA = UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000003");
	static final UUID FOTOGRAFIA = UUID.fromString("0a6c43c1-7f2e-4f6a-9d5c-2b1f00000001");
	static final Instant EXPIRA = Instant.parse("2026-10-07T03:00:00Z");

	static CodigoDoLink comSegredo(String segredo) {
		return new CodigoDoLink(new ConfiguracaoDoResumo("05:00", Duration.ofHours(2), Duration.ofMinutes(15), segredo,
				"http://localhost:4200", false));
	}

	final CodigoDoLink codigos = comSegredo("segredo-ficticio-do-teste-do-codigo-0001");

	@Test
	void ca7_oCodigoConfereEDizAEmpresaAFotografiaEAExpiracao() {
		String codigo = codigos.gerar(EMPRESA, FOTOGRAFIA, EXPIRA);

		assertThat(codigo).hasSize(CodigoDoLink.TAMANHO).matches("[A-Za-z0-9_-]+");
		assertThat(codigos.conferir(codigo))
			.contains(new CodigoDoLink.Conferido(EMPRESA, FOTOGRAFIA, EXPIRA));
	}

	@Test
	void ca7_qualquerCaractereTrocado_ficaInvalido() {
		String codigo = codigos.gerar(EMPRESA, FOTOGRAFIA, EXPIRA);
		String alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
		for (int i = 0; i < codigo.length(); i++) {
			for (char c : alfabeto.toCharArray()) {
				if (c == codigo.charAt(i)) {
					continue;
				}
				String trocado = codigo.substring(0, i) + c + codigo.substring(i + 1);
				assertThat(codigos.conferir(trocado)).as("posição %d com %s", i, c).isEmpty();
			}
		}
		assertThat(codigos.conferir(codigo + "A")).isEmpty();
		assertThat(codigos.conferir(codigo.substring(1))).isEmpty();
		assertThat(codigos.conferir("")).isEmpty();
		assertThat(codigos.conferir(null)).isEmpty();
		assertThat(codigos.conferir(codigo.replace('A', '+'))).isEmpty();
	}

	@Test
	void ca7_codigoDeOutroSegredo_ficaInvalido() {
		String deOutro = comSegredo("outro-segredo-ficticio-com-32-caracteres-x").gerar(EMPRESA, FOTOGRAFIA, EXPIRA);
		assertThat(codigos.conferir(deOutro)).isEmpty();
	}

	@Test
	void ca9_aEmpresaTrocadaSemRefazerAAssinatura_ficaInvalido() {
		byte[] bytes = Base64.getUrlDecoder().decode(codigos.gerar(EMPRESA, FOTOGRAFIA, EXPIRA));
		java.nio.ByteBuffer.wrap(bytes).putLong(0, OUTRA.getMostSignificantBits()).putLong(8, OUTRA.getLeastSignificantBits());
		assertThat(codigos.conferir(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes))).isEmpty();
	}

	@Test
	void rn9_oCodigoNaoTemNadaLegivel() {
		String codigo = codigos.gerar(EMPRESA, FOTOGRAFIA, EXPIRA);
		String decodificado = new String(Base64.getUrlDecoder().decode(codigo), StandardCharsets.ISO_8859_1);
		assertThat(codigo).doesNotContain("HML", "Lessa", "exemplo", EMPRESA.toString());
		assertThat(decodificado).doesNotContain("HML", "Lessa", "exemplo");
	}

}
