package br.com.movia.usuarios.internal;

import java.util.Objects;
import java.util.UUID;
import java.util.function.Supplier;

import jakarta.persistence.EntityManager;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Grava em outra empresa dentro da transação já aberta, para o cadastro de usuário ser tudo ou nada
 * em várias empresas (008, RN-13; ADR-029).
 *
 * <p>Troca o {@code app.empresa_id} da transação e o {@link EmpresaContexto}, roda a ação e volta
 * para a empresa anterior. O RLS continua valendo: cada linha só é lida ou gravada na empresa da vez,
 * como no seed (cada vínculo no contexto da própria empresa). A troca só é aceita para a empresa da
 * sessão ou, para o admin do sistema, para uma empresa ativa (007, RN-5). Qualquer outro pedido é
 * recusado. Interna ao módulo de usuários: nenhum outro módulo troca de empresa.
 *
 * <p>Na troca da senha provisória (009, RN-12), a sessão ainda não tem empresa: aí a troca só vai
 * para as empresas em que a própria conta logada tem vínculo ativo, lidas do banco, nunca do pedido.
 */
@Component
class TrocaDeEmpresa {

	private final EntityManager em;
	private final ListagemPrivilegiadaDeEmpresas empresas;
	private final ContasJdbc contas;

	TrocaDeEmpresa(EntityManager em, ListagemPrivilegiadaDeEmpresas empresas, ContasJdbc contas) {
		this.em = em;
		this.empresas = empresas;
		this.contas = contas;
	}

	<T> T executarNa(UUID empresa, Supplier<T> acao) {
		Objects.requireNonNull(empresa, "empresa");
		exigirTransacao();
		exigirAcesso(empresa);
		return trocar(empresa, acao);
	}

	/**
	 * Roda a ação em cada empresa em que a conta logada tem vínculo ativo, com ou sem empresa na
	 * sessão (009, RN-12).
	 */
	void executarEmCadaEmpresaDaPropriaConta(Runnable acao) {
		exigirTransacao();
		UsuarioLogado usuario = UsuarioLogado.atual()
			.orElseThrow(() -> new AccessDeniedException("Sem sessão"));
		for (UUID empresa : contas.empresasComVinculoAtivo(usuario.usuarioId())) {
			trocar(empresa, () -> {
				acao.run();
				return null;
			});
		}
	}

	private static void exigirTransacao() {
		if (!TransactionSynchronizationManager.isActualTransactionActive()) {
			throw new IllegalStateException("A troca de empresa só vale dentro de uma transação");
		}
	}

	private <T> T trocar(UUID empresa, Supplier<T> acao) {
		UUID anterior = EmpresaContexto.atual().orElse(null);
		em.flush();
		definir(empresa);
		// Se a ação falhar, a empresa não é devolvida: a transação vai ser desfeita, e o set_config
		// local some com ela. Numa transação abortada, o banco recusaria o comando e esconderia o erro.
		T resultado = EmpresaContexto.executarComo(empresa, () -> {
			T r = acao.get();
			em.flush();
			return r;
		});
		definir(anterior);
		return resultado;
	}

	private void exigirAcesso(UUID empresa) {
		UsuarioLogado usuario = UsuarioLogado.atual()
			.filter(UsuarioLogado::temEmpresa)
			.orElseThrow(() -> new AccessDeniedException("Sem sessão numa empresa"));
		boolean daSessao = usuario.empresa().id().equals(empresa);
		boolean ativaParaOAdminDoSistema = usuario.adminDoSistema()
				&& empresas.listarAtivas().stream().anyMatch(e -> e.id().equals(empresa));
		if (!daSessao && !ativaParaOAdminDoSistema) {
			throw new AccessDeniedException("Empresa fora do acesso da sessão");
		}
	}

	private void definir(UUID empresa) {
		em.createNativeQuery("select set_config('app.empresa_id', :empresa, true)")
			.setParameter("empresa", empresa == null ? "" : empresa.toString())
			.getSingleResult();
	}

}
