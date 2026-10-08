package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.TimeZone;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import br.com.movia.teste.RelogioDeTeste;

/** Hora e Retry-After da resposta de bloqueio (RN-7 e CA-15 da 021), e os valores padrão (CA-14). */
class RespostaDoBloqueioTest {

	static final Instant DEZ_HORAS = RelogioDeTeste.brasilia(2026, 10, 8, 10, 0, 0);

	@Test
	void ca15_comOServidorEmUtcAHoraContinuaADeBrasilia() {
		TimeZone original = TimeZone.getDefault();
		try {
			TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
			ErroDeAcesso erro = ErroDeAcesso.bloqueado(DEZ_HORAS.plus(Duration.ofMinutes(15)), DEZ_HORAS);

			assertThat(Instant.parse("2026-10-08T13:00:00Z")).isEqualTo(DEZ_HORAS);
			assertThat(erro.status()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS);
			assertThat(erro.titulo()).isEqualTo("Muitas tentativas de entrada.");
			assertThat(erro.detalhe()).endsWith("Tente novamente às 10:15.");
			assertThat(erro.tentarDepoisDe()).isEqualTo(900);
		}
		finally {
			TimeZone.setDefault(original);
		}
	}

	@Test
	void ca15_fimNoMeioDoMinutoArredondaAHoraESegundosParaCima() {
		Instant inicio = DEZ_HORAS.plusSeconds(20);
		ErroDeAcesso erro = ErroDeAcesso.bloqueado(inicio.plus(Duration.ofMinutes(15)), inicio);
		assertThat(erro.detalhe()).endsWith("Tente novamente às 10:16.");
		assertThat(erro.tentarDepoisDe()).isEqualTo(900);

		ErroDeAcesso quaseNoFim = ErroDeAcesso.bloqueado(DEZ_HORAS.plusSeconds(900), DEZ_HORAS.plusMillis(899_001));
		assertThat(quaseNoFim.tentarDepoisDe()).isEqualTo(1);
	}

	@Test
	void ca14_valoresPadraoSao5FalhasE15MinutosEValoresInvalidosSaoRecusados() {
		ConfiguracaoDoLogin padrao = new ConfiguracaoDoLogin(5, Duration.ofMinutes(15));
		assertThat(padrao.limiteDeFalhas()).isEqualTo(5);
		assertThatThrownBy(() -> new ConfiguracaoDoLogin(0, Duration.ofMinutes(15)))
			.isInstanceOf(IllegalArgumentException.class);
		assertThatThrownBy(() -> new ConfiguracaoDoLogin(5, Duration.ZERO)).isInstanceOf(IllegalArgumentException.class);
	}

}
