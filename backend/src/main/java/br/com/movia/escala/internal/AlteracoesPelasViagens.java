package br.com.movia.escala.internal;

import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.movia.viagens.VeiculoOuMotoristaAlterado;

/**
 * Registra em {@code escala_alteracao} a troca de veículo ou motorista de uma viagem de hoje feita na
 * edição da viagem (018d), na transação da edição, para ela entrar em "Enviar alterações" (015c). A
 * escala já depende das viagens; o evento evita a dependência de volta (como a 024b com a frota).
 */
@Component
class AlteracoesPelasViagens {

	private final ServicoDeTrocas trocas;

	AlteracoesPelasViagens(ServicoDeTrocas trocas) {
		this.trocas = trocas;
	}

	@EventListener
	void aoAlterar(VeiculoOuMotoristaAlterado evento) {
		if (!TransactionSynchronizationManager.isActualTransactionActive()) {
			throw new IllegalStateException("A alteração da escala precisa ser gravada na transação da edição");
		}
		trocas.registrarAlteracao(evento.dia(), evento.acao(), evento.tipo(), evento.viagem(), evento.antes(),
				evento.depois(), null);
	}

}
