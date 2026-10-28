package br.com.movia.auditoria.internal;

import java.util.List;
import java.util.Map;

import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.AcessoNaEmpresa;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Grava no histórico da empresa acessada as entradas, escolhas de empresa, saídas e sessões
 * expiradas (RN-9 da demanda 003). Cada registro roda na própria transação, no contexto da
 * empresa do evento.
 */
@Component
class OuvinteDeAcessos {

	static final String ENTIDADE = "acesso";

	private final GravadorDeHistorico gravador;
	private final TransactionTemplate novaTransacao;

	OuvinteDeAcessos(GravadorDeHistorico gravador, PlatformTransactionManager transacoes) {
		this.gravador = gravador;
		this.novaTransacao = new TransactionTemplate(transacoes);
		this.novaTransacao.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
	}

	@EventListener
	void registrar(AcessoNaEmpresa acesso) {
		Operacao operacao = switch (acesso.tipo()) {
			case ENTRADA -> Operacao.ENTRADA;
			case ESCOLHA_DE_EMPRESA -> Operacao.ESCOLHA_EMPRESA;
			case SAIDA -> Operacao.SAIDA;
			case SESSAO_EXPIRADA -> Operacao.SESSAO_EXPIRADA;
		};
		Map<String, String> detalhe = acesso.perfis().isEmpty() ? Map.of() : Map.of("perfil", String.join(",", acesso.perfis()));
		var registro = new GravadorDeHistorico.Registro(acesso.empresaId(), acesso.ocorridoEm(),
				GravadorDeHistorico.Autor.usuario(acesso.usuarioId(), acesso.nomeDoUsuario(), acesso.adminDoSistema()), ENTIDADE,
				acesso.usuarioId(), operacao, List.of(), detalhe, null);
		EmpresaContexto.executarComo(acesso.empresaId(),
				() -> novaTransacao.executeWithoutResult(status -> gravador.gravar(registro)));
	}

}
