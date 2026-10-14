package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.documentos.DocumentosDosDonos.Linha;
import br.com.movia.documentos.SituacaoDoDocumento;

/** Regras puras da lista de ônibus (037a): a precedência da situação, o próximo vencimento e o pior documento. */
class SituacaoDaListaTest {

	@Test
	void rn2_precedencia_desativadoParadoOficinaViagemPronto() {
		assertThat(SituacaoDaLista.situacao(false, true, true, true, true)).isEqualTo("desativado");
		assertThat(SituacaoDaLista.situacao(true, true, true, true, true)).isEqualTo("parado");
		assertThat(SituacaoDaLista.situacao(true, false, true, false, true)).isEqualTo("oficina");
		assertThat(SituacaoDaLista.situacao(true, false, false, true, true)).isEqualTo("oficina");
		assertThat(SituacaoDaLista.situacao(true, false, false, false, true)).isEqualTo("viagem");
		assertThat(SituacaoDaLista.situacao(true, false, false, false, false)).isEqualTo("pronto");
	}

	@Test
	void rn13_semDataVemPrimeiro_senaoOMenorNumeroDeDias() {
		Linha crlv = linha("CRLV", 200L, SituacaoDoDocumento.EM_DIA);
		Linha seguro = linha("Seguro APP/RC", 9L, SituacaoDoDocumento.CRITICO);
		Linha licenca = linha("Licença de fretamento", -6L, SituacaoDoDocumento.VENCIDO);
		Linha semData = linha("Aferição do cronotacógrafo", null, SituacaoDoDocumento.SEM_DATA);

		assertThat(SituacaoDaLista.proximoVencimento(List.of(crlv, seguro)).tipo()).isEqualTo("Seguro APP/RC");
		assertThat(SituacaoDaLista.proximoVencimento(List.of(crlv, seguro, licenca)).tipo())
			.isEqualTo("Licença de fretamento");
		assertThat(SituacaoDaLista.proximoVencimento(List.of(crlv, licenca, semData)).tipo())
			.isEqualTo("Aferição do cronotacógrafo");
		assertThat(SituacaoDaLista.proximoVencimento(List.of())).isNull();
	}

	@Test
	void rn8_piorDocumento_vencidoSemDataVencendoEmDia() {
		Linha emDia = linha("CRLV", 200L, SituacaoDoDocumento.EM_DIA);
		Linha atencao = linha("Seguro APP/RC", 25L, SituacaoDoDocumento.ATENCAO);
		Linha semData = linha("Aferição", null, SituacaoDoDocumento.SEM_DATA);
		Linha vencido = linha("Licença", -1L, SituacaoDoDocumento.VENCIDO);

		assertThat(SituacaoDaLista.piorDocumento(List.of(emDia))).isEqualTo("em_dia");
		assertThat(SituacaoDaLista.piorDocumento(List.of(emDia, atencao))).isEqualTo("vencendo");
		assertThat(SituacaoDaLista.piorDocumento(List.of(atencao, semData))).isEqualTo("sem_data");
		assertThat(SituacaoDaLista.piorDocumento(List.of(semData, vencido))).isEqualTo("vencido");
		assertThat(SituacaoDaLista.piorDocumento(List.of())).isNull();
	}

	private static Linha linha(String tipo, Long dias, SituacaoDoDocumento situacao) {
		LocalDate validade = dias == null ? null : LocalDate.of(2026, 10, 6).plusDays(dias);
		return new Linha(UUID.randomUUID(), tipo, true, false, dias == null ? null : UUID.randomUUID(), validade,
				situacao, dias, false, null, null);
	}

}
