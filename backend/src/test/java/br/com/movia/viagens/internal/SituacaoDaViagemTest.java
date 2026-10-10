package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.time.YearMonth;

import org.junit.jupiter.api.Test;

import br.com.movia.auditoria.MotivoObrigatorioException;
import br.com.movia.viagens.RecusaNaViagem;
import br.com.movia.viagens.internal.SituacaoDaViagem.Acao;

/** Demanda 018b: a tabela de ações por situação (RN-1 e RN-2) e as regras do motivo, sem banco. */
class SituacaoDaViagemTest {

	static final LocalDate D = LocalDate.of(2026, 10, 6);

	@Test
	void rn2_programadaDepoisDeHoje_cancelarEExcluirComoCriadaPorEngano() {
		assertThat(SituacaoDaViagem.permitidas("programada", D.plusDays(1), D)).containsExactlyInAnyOrder(Acao.CANCELAR,
				Acao.EXCLUIR);
		assertThat(SituacaoDaViagem.marcada("programada", D.plusDays(1), D)).isTrue();
	}

	@Test
	void rn2_programadaDeHoje_cancelarNaoRealizadaEExcluir_aindaMarcada() {
		assertThat(SituacaoDaViagem.permitidas("programada", D, D)).containsExactlyInAnyOrder(Acao.CANCELAR,
				Acao.NAO_REALIZADA, Acao.EXCLUIR);
		assertThat(SituacaoDaViagem.marcada("programada", D, D)).isTrue();
	}

	@Test
	void rn2_programadaDeOntem_naoRealizadaEExcluirComConfirmacaoDupla() {
		assertThat(SituacaoDaViagem.permitidas("programada", D.minusDays(1), D))
			.containsExactlyInAnyOrder(Acao.NAO_REALIZADA, Acao.EXCLUIR);
		assertThat(SituacaoDaViagem.marcada("programada", D.minusDays(1), D)).isFalse();
	}

	@Test
	void ca12_emAndamentoSemNenhumaAcao_concluidaSemCancelar() {
		assertThat(SituacaoDaViagem.permitidas("em_andamento", D, D)).isEmpty();
		assertThat(SituacaoDaViagem.permitidas("concluida", D, D)).containsExactlyInAnyOrder(Acao.NAO_REALIZADA,
				Acao.EXCLUIR);
		assertThat(SituacaoDaViagem.marcada("concluida", D, D)).isFalse();
	}

	@Test
	void rn2_naoRealizadaSoExcluir_canceladaSoDesfazerAPartirDeHoje() {
		assertThat(SituacaoDaViagem.permitidas("nao_realizada", D.minusDays(28), D)).containsExactly(Acao.EXCLUIR);
		assertThat(SituacaoDaViagem.permitidas("cancelada", D, D)).containsExactly(Acao.DESFAZER_CANCELAMENTO);
		assertThat(SituacaoDaViagem.permitidas("cancelada", D.plusDays(3), D))
			.containsExactly(Acao.DESFAZER_CANCELAMENTO);
		assertThat(SituacaoDaViagem.permitidas("cancelada", D.minusDays(1), D)).isEmpty();
	}

	@Test
	void rn14_statusPeloNomeDaTela() {
		assertThat(SituacaoDaViagem.nomeDoStatus("cancelada")).isEqualTo("Cancelada");
		assertThat(SituacaoDaViagem.nomeDoStatus("nao_realizada")).isEqualTo("Não realizada");
		assertThat(SituacaoDaViagem.nomeDoStatus("em_andamento")).isEqualTo("Em andamento");
	}

	@Test
	void ca2_motivoVazioRecusadoCom422_longoOuCurtoDemaisTambem() {
		assertThatThrownBy(() -> GravacaoNoBanco.motivo("  ", 1)).isInstanceOf(MotivoObrigatorioException.class);
		assertThatThrownBy(() -> GravacaoNoBanco.motivo(null, 3)).isInstanceOf(MotivoObrigatorioException.class);
		assertThatThrownBy(() -> GravacaoNoBanco.motivo("x".repeat(301), 1)).isInstanceOf(RecusaNaViagem.class)
			.extracting(e -> ((RecusaNaViagem) e).status())
			.isEqualTo(422);
		assertThatThrownBy(() -> GravacaoNoBanco.motivo("ab", 3)).isInstanceOf(RecusaNaViagem.class)
			.hasMessage("Escreva o motivo com pelo menos 3 caracteres.");
		assertThat(GravacaoNoBanco.motivo("  Cliente cancelou ", 1)).isEqualTo("Cliente cancelou");
		assertThat(GravacaoNoBanco.motivo("x".repeat(300), 3)).hasSize(300);
	}

	@Test
	void rn15_mesDaMedicaoPorExtenso() {
		assertThat(GravacaoNoBanco.mes(YearMonth.of(2026, 9))).isEqualTo("setembro/2026");
	}

}
