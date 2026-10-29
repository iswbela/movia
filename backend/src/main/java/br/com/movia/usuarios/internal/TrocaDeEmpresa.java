package br.com.movia.usuarios.internal;

import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Consumer;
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
 *
 * <p>Na troca do nome (010, RN-17), a entrada vai para cada empresa em que a pessoa tem vínculo,
 * ativo ou não, também lidas do banco. Só vale para uma pessoa com vínculo na empresa da sessão, e
 * quem chama já conferiu que pode trocar o nome dela (RN-8).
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
	 * Roda a ação no cliente de uma linha da lista de Usuários (050c, RN-8): sem cliente, ou com o da sessão, na
	 * própria sessão; com outro, só para o admin Movia e num cliente ativo, como {@link #executarNa}.
	 */
	<T> T naEmpresaDaLinha(UUID empresa, Supplier<T> acao) {
		UsuarioLogado usuario = UsuarioLogado.atual()
			.filter(UsuarioLogado::temEmpresa)
			.orElseThrow(() -> new AccessDeniedException("Sem sessão numa empresa"));
		if (empresa == null || empresa.equals(usuario.empresa().id())) {
			return acao.get();
		}
		return executarNa(empresa, acao);
	}

	/**
	 * Só leitura em qualquer cliente, ativo ou inativo, para o admin Movia (050c, RN-4): a lista de Usuários lê os
	 * vínculos de cada cliente no contexto dele, com o RLS valendo. Os outros só leem a empresa da sessão.
	 */
	<T> T lerNa(UUID empresa, Supplier<T> leitura) {
		Objects.requireNonNull(empresa, "empresa");
		exigirTransacao();
		UsuarioLogado usuario = UsuarioLogado.atual()
			.filter(UsuarioLogado::temEmpresa)
			.orElseThrow(() -> new AccessDeniedException("Sem sessão numa empresa"));
		boolean daSessao = usuario.empresa().id().equals(empresa);
		boolean existeParaOAdminDoSistema = usuario.adminDoSistema()
				&& empresas.listarTodas().stream().anyMatch(e -> e.id().equals(empresa));
		if (!daSessao && !existeParaOAdminDoSistema) {
			throw new AccessDeniedException("Empresa fora do acesso da sessão");
		}
		return trocar(empresa, leitura);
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

	/**
	 * Roda a ação em cada empresa em que a conta tem vínculo, ativo ou não (010, RN-17). A conta
	 * precisa ter vínculo com a empresa do contexto: a da sessão ou, para o admin Movia, a da linha (050c).
	 */
	void executarEmCadaEmpresaDaConta(UUID conta, Consumer<UUID> acao) {
		exigirTransacao();
		UsuarioLogado.atual()
			.filter(UsuarioLogado::temEmpresa)
			.orElseThrow(() -> new AccessDeniedException("Sem sessão numa empresa"));
		UUID doContexto = EmpresaContexto.atual()
			.orElseThrow(() -> new AccessDeniedException("Sem empresa no contexto"));
		List<UUID> empresasDaConta = contas.empresasComVinculo(conta);
		if (!empresasDaConta.contains(doContexto)) {
			throw new AccessDeniedException("Conta sem vínculo com a empresa da sessão");
		}
		for (UUID empresa : empresasDaConta) {
			trocar(empresa, () -> {
				acao.accept(empresa);
				return null;
			});
		}
	}

	private static void exigirTransacao() {
		if (!TransactionSynchronizationManager.isActualTransactionActive()) {
			throw new IllegalStateException("A troca de empresa só vale dentro de uma transação");
		}
	}

	/** SCRUM-6: desativação administrativa também nos clientes inativos, sempre com RLS. */
	void executarNosVinculosParaAdmin(UUID conta, Runnable acao) {
		exigirTransacao();
		UsuarioLogado.atual().filter(UsuarioLogado::adminDoSistema)
			.orElseThrow(() -> new AccessDeniedException("Só o admin Movia altera estes vínculos"));
		for (UUID empresa : contas.empresasComVinculo(conta)) {
			trocar(empresa, () -> {
				acao.run();
				return null;
			});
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
