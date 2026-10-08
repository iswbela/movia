package br.com.movia.auditoria.internal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.LeiturasSensiveis;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Grava a leitura de dado sensível como operação {@code leitura}, com o campo marcado como
 * sensível e sem valores, na transação de quem chama (demanda 013a, RN-9).
 */
@Component
class RegistroDeLeituras implements LeiturasSensiveis {

	private final GravadorDeHistorico gravador;

	RegistroDeLeituras(GravadorDeHistorico gravador) {
		this.gravador = gravador;
	}

	@Override
	public void registrar(String entidade, UUID registroId, String campo) {
		if (!TransactionSynchronizationManager.isActualTransactionActive()) {
			throw new IllegalStateException("Leitura de dado sensível registrada fora de uma transação");
		}
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Leitura de dado sensível sem empresa no contexto"));
		gravador.gravar(new GravadorDeHistorico.Registro(empresa, Instant.now(), GravadorDeHistorico.autorAtual(),
				entidade, registroId, Operacao.LEITURA, List.of(new Alteracao(campo, null, null, true)), null, null));
	}

}
