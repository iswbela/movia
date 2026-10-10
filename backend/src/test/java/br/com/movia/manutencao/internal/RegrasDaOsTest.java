package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import br.com.movia.manutencao.internal.RegrasDaOs.Status;

/** Demanda 024b: transições da RN-1 e mensagens da RN-3, nas 30 combinações (CA-2). */
class RegrasDaOsTest {

	@Test
	void ca2_asTrintaCombinacoesSeguemARn1_eAsRecusadasTemAMensagemDaRn3() {
		Map<String, String> esperado = new LinkedHashMap<>();
		// Aberta
		esperado.put("aberta>em_diagnostico", null);
		esperado.put("aberta>aguardando_peca",
				"De Aberta, a OS só pode ir para Em diagnóstico, Em execução ou Cancelada.");
		esperado.put("aberta>em_execucao", null);
		esperado.put("aberta>concluida", RegrasDaOs.ANTES_DE_CONCLUIR);
		esperado.put("aberta>cancelada", null);
		// Em diagnóstico
		esperado.put("em_diagnostico>aberta", RegrasDaOs.NAO_VOLTA_PARA_ABERTA);
		esperado.put("em_diagnostico>aguardando_peca", null);
		esperado.put("em_diagnostico>em_execucao", null);
		esperado.put("em_diagnostico>concluida", RegrasDaOs.ANTES_DE_CONCLUIR);
		esperado.put("em_diagnostico>cancelada", null);
		// Aguardando peça
		esperado.put("aguardando_peca>aberta", RegrasDaOs.NAO_VOLTA_PARA_ABERTA);
		esperado.put("aguardando_peca>em_diagnostico",
				"De Aguardando peça, a OS só pode ir para Em execução ou Cancelada.");
		esperado.put("aguardando_peca>em_execucao", null);
		esperado.put("aguardando_peca>concluida", RegrasDaOs.ANTES_DE_CONCLUIR);
		esperado.put("aguardando_peca>cancelada", null);
		// Em execução
		esperado.put("em_execucao>aberta", RegrasDaOs.NAO_VOLTA_PARA_ABERTA);
		esperado.put("em_execucao>em_diagnostico",
				"De Em execução, a OS só pode ir para Aguardando peça ou Concluída.");
		esperado.put("em_execucao>aguardando_peca", null);
		esperado.put("em_execucao>concluida", null);
		esperado.put("em_execucao>cancelada", RegrasDaOs.EM_EXECUCAO_NAO_CANCELA);
		// Concluída
		esperado.put("concluida>aberta", RegrasDaOs.NAO_VOLTA_PARA_ABERTA);
		esperado.put("concluida>em_diagnostico", null);
		esperado.put("concluida>aguardando_peca", RegrasDaOs.PARA_REABRIR);
		esperado.put("concluida>em_execucao", RegrasDaOs.PARA_REABRIR);
		esperado.put("concluida>cancelada", RegrasDaOs.PARA_REABRIR);
		// Cancelada
		for (String para : new String[] { "aberta", "em_diagnostico", "aguardando_peca", "em_execucao", "concluida" }) {
			esperado.put("cancelada>" + para, RegrasDaOs.CANCELADA_NAO_MUDA);
		}

		Map<String, String> obtido = new LinkedHashMap<>();
		for (Status de : Status.values()) {
			for (Status para : Status.values()) {
				if (de != para) {
					obtido.put(de.codigo + ">" + para.codigo, RegrasDaOs.recusa(de, para).orElse(null));
				}
			}
		}

		assertThat(obtido).hasSize(30).isEqualTo(esperado);
		assertThat(esperado.values().stream().filter(m -> m == null)).as("permitidas").hasSize(11);
	}

	@Test
	void ca1_mensagemDaMassaParaConcluirSemPassarPorEmExecucao() {
		assertThat(RegrasDaOs.recusa(Status.ABERTA, Status.CONCLUIDA))
			.contains("Antes de concluir, a OS precisa passar por Em execução.");
		assertThat(RegrasDaOs.CAMPOS_FALTANDO)
			.isEqualTo("Para concluir, informe custo de peças, mão de obra e o km do veículo.");
	}

	@Test
	void ca5_mensagemDeStatusMudadoCitaOStatusGravado() {
		assertThat(RegrasDaOs.mudouEnquantoOlhava(Status.EM_EXECUCAO))
			.isEqualTo("Esta OS mudou de status enquanto você olhava (agora: Em execução). O quadro foi atualizado.");
	}

}
