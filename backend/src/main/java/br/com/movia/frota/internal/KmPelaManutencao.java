package br.com.movia.frota.internal;

import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.manutencao.KmInformadoNaConclusao;

/**
 * Grava no ônibus o km informado na conclusão de uma OS (demanda 024b, RN-9, item 2), na transação
 * da conclusão: se algo falhar depois, a conclusão e o km são desfeitos juntos (CA-11). A entrada
 * "Km atual: antes → depois" vai para o histórico do ônibus com o motivo "Conclusão da OS-…" (RN-17).
 * A frota já depende da manutenção; o evento evita a dependência de volta.
 */
@Component
class KmPelaManutencao {

	private final Veiculos veiculos;
	private final Auditoria auditoria;

	KmPelaManutencao(Veiculos veiculos, Auditoria auditoria) {
		this.veiculos = veiculos;
		this.auditoria = auditoria;
	}

	@EventListener
	void aoConcluir(KmInformadoNaConclusao evento) {
		if (!TransactionSynchronizationManager.isActualTransactionActive()) {
			throw new IllegalStateException("O km da conclusão precisa ser gravado na transação da OS");
		}
		Veiculo onibus = veiculos.findById(evento.onibus())
			.orElseThrow(() -> new IllegalStateException("Ônibus da OS não encontrado na empresa"));
		auditoria.comMotivo(evento.motivo(), () -> {
			onibus.avancarKm(evento.km());
		});
	}

}
