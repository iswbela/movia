package br.com.movia.isolamento;

import java.util.UUID;

import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;

/**
 * Empresas A e B criadas no próprio teste, cada uma com um registro na tabela de amostra,
 * gravado pela aplicação no contexto da própria empresa.
 */
record CenarioDeIsolamento(UUID empresaA, UUID empresaB, UUID registroA, UUID registroB) {

	static CenarioDeIsolamento criar(AmostraRepository amostras, TransactionTemplate transacao) {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID registroA = gravar(a, "registro da empresa A", amostras, transacao);
		UUID registroB = gravar(b, "registro da empresa B", amostras, transacao);
		return new CenarioDeIsolamento(a, b, registroA, registroB);
	}

	static UUID gravar(UUID empresa, String descricao, AmostraRepository amostras, TransactionTemplate transacao) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(status -> amostras.save(new Amostra(empresa, descricao)).getId()));
	}

}
