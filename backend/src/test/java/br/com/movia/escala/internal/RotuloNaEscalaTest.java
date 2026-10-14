package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.escala.internal.CalculoDosConflitos.Conflito;
import br.com.movia.escala.internal.CalculoDosConflitos.Tipo;
import br.com.movia.escala.internal.RotuloNaEscala.Rotulo;

/** Demanda 036, RN-11: o rótulo e a cor de cada conflito em "Alertas de hoje". */
class RotuloNaEscalaTest {

	private static final UUID ROGERIO = UUID.randomUUID();
	private static final UUID THIAGO = UUID.randomUUID();

	@Test
	void rn11_veiculoIndisponivelESobreposicaoSaoAlertasLaranja() {
		assertThat(rotulo(Tipo.VEICULO_INDISPONIVEL, "veiculo-" + UUID.randomUUID()))
			.isEqualTo(new Rotulo("Alerta · veículo indisponível", "alerta"));
		assertThat(rotulo(Tipo.SOBREPOSICAO, "sobreposicao-a-b"))
			.isEqualTo(new Rotulo("Alerta · sobreposição de horário", "alerta"));
	}

	@Test
	void rn11_ca5_motoristaPeloDocumentoEVencidoEmVermelho() {
		assertThat(rotulo(Tipo.MOTORISTA_NAO_PODE_DIRIGIR, "motorista-" + ROGERIO))
			.isEqualTo(new Rotulo("Vencido · documento", "vencido"));
	}

	@Test
	void rn11_ca7_motoristaPorProblemaAvisadoEAlertaLaranja() {
		assertThat(rotulo(Tipo.MOTORISTA_NAO_PODE_DIRIGIR, "motorista-" + THIAGO))
			.isEqualTo(new Rotulo("Alerta · motorista indisponível", "alerta"));
	}

	@Test
	void motoristaAusenteEAlertaLaranja() {
		assertThat(rotulo(Tipo.MOTORISTA_AUSENTE, "motorista-" + THIAGO))
			.isEqualTo(new Rotulo("Alerta · motorista ausente", "alerta"));
	}

	@Test
	void semOsTrechosDoAviso_oMotoristaCaiPeloDocumento() {
		Conflito c = conflito(Tipo.MOTORISTA_NAO_PODE_DIRIGIR, "motorista-" + THIAGO);
		assertThat(RotuloNaEscala.de(c, Map.of())).isEqualTo(new Rotulo("Vencido · documento", "vencido"));
	}

	private static Rotulo rotulo(Tipo tipo, String id) {
		return RotuloNaEscala.de(conflito(tipo, id), Map.of(THIAGO, "não vai dirigir (faltou, avisado às 06:42)"));
	}

	private static Conflito conflito(Tipo tipo, String id) {
		return new Conflito(id, tipo, "Bloqueante · qualquer", "texto", List.of(), 0, List.of(), null, null);
	}

}
