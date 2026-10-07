package br.com.movia.isolamento;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.ExecutorPorEmpresa;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.TesteIntegrado;

/** CA-11 e CA-12: o job roda empresa por empresa, cada uma vendo só os próprios dados. */
@ExtendWith(OutputCaptureExtension.class)
class ExecutorPorEmpresaTest extends TesteIntegrado {

	@Autowired
	ExecutorPorEmpresa executor;

	@Autowired
	AmostraRepository amostras;

	@Autowired
	TransactionTemplate transacao;

	@Test
	void ca11_rodaUmaVezPorEmpresaAtivaVendoSoOsPropriosRegistros() {
		CenarioDeIsolamento cenario = CenarioDeIsolamento.criar(amostras, transacao);
		UUID inativa = BancoComoDono.criarEmpresa(false);

		Map<UUID, Integer> execucoes = new ConcurrentHashMap<>();
		Map<UUID, List<UUID>> visto = new ConcurrentHashMap<>();

		ExecutorPorEmpresa.Resultado resultado = executor.executarEmCadaEmpresaAtiva("contar registros", empresa -> {
			execucoes.merge(empresa, 1, Integer::sum);
			visto.put(empresa, amostras.findAll().stream().map(Amostra::getEmpresaId).distinct().toList());
		});

		assertThat(execucoes).containsEntry(cenario.empresaA(), 1).containsEntry(cenario.empresaB(), 1);
		assertThat(execucoes).doesNotContainKey(inativa);
		assertThat(visto.get(cenario.empresaA())).containsExactly(cenario.empresaA());
		assertThat(visto.get(cenario.empresaB())).containsExactly(cenario.empresaB());
		assertThat(resultado.falhas()).isEmpty();
	}

	@Test
	void ca12_falhaEmUmaEmpresaVaiParaOLogENaoImpedeAsOutras(CapturedOutput saida) {
		CenarioDeIsolamento cenario = CenarioDeIsolamento.criar(amostras, transacao);
		Map<UUID, List<UUID>> visto = new ConcurrentHashMap<>();

		ExecutorPorEmpresa.Resultado resultado = executor.executarEmCadaEmpresaAtiva("tarefa com falha", empresa -> {
			if (empresa.equals(cenario.empresaA())) {
				throw new IllegalStateException("falha simulada");
			}
			visto.put(empresa, amostras.findAll().stream().map(Amostra::getEmpresaId).distinct().toList());
		});

		assertThat(resultado.falhas()).containsKey(cenario.empresaA());
		assertThat(resultado.concluidas()).contains(cenario.empresaB()).doesNotContain(cenario.empresaA());
		assertThat(visto.get(cenario.empresaB())).containsExactly(cenario.empresaB());
		assertThat(saida.getOut() + saida.getErr())
			.contains("Tarefa 'tarefa com falha' falhou na empresa " + cenario.empresaA());
	}

}
