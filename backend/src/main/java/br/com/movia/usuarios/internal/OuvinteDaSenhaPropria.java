package br.com.movia.usuarios.internal;

import java.util.List;
import java.util.Map;

import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.SenhaPropriaCriada;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Grava "criou a própria senha" no histórico de cada empresa em que a pessoa tem vínculo ativo, com
 * ela como autora (RN-12 da 009). Roda na transação da troca: se o histórico falhar, a senha não
 * muda. Não grava a senha, nem como campo sensível.
 */
@Component
class OuvinteDaSenhaPropria {

	private final TrocaDeEmpresa troca;
	private final RegistroDeHistorico historico;

	OuvinteDaSenhaPropria(TrocaDeEmpresa troca, RegistroDeHistorico historico) {
		this.troca = troca;
		this.historico = historico;
	}

	@EventListener
	void registrar(SenhaPropriaCriada evento) {
		boolean daSessao = UsuarioLogado.atual().map(u -> u.usuarioId().equals(evento.usuarioId())).orElse(false);
		if (!daSessao) {
			throw new IllegalStateException("A senha própria só é criada pela própria pessoa, na sessão dela");
		}
		troca.executarEmCadaEmpresaDaPropriaConta(() -> historico.registrar(ServicoDeUsuarios.ENTIDADE,
				evento.usuarioId(), Operacao.ALTERACAO, List.of(),
				Map.of("evento", ServicoDeUsuarios.CRIOU_A_PROPRIA_SENHA)));
	}

}
