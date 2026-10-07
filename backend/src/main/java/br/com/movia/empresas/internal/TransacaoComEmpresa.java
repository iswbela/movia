package br.com.movia.empresas.internal;

import java.util.UUID;

import jakarta.persistence.EntityManager;
import jakarta.persistence.EntityManagerFactory;
import jakarta.persistence.EntityTransaction;

import org.springframework.orm.jpa.EntityManagerHolder;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import br.com.movia.empresas.EmpresaContexto;

/**
 * Gerenciador de transações que repassa ao banco a empresa do contexto, logo no início de cada
 * transação, com {@code set_config('app.empresa_id', id, true)}.
 *
 * <p>O terceiro argumento ({@code true}) limita o valor à transação: ele some no commit ou no
 * rollback e não vaza para a próxima transação que pegar a mesma conexão do pool. Sem contexto,
 * nada é definido e o RLS não devolve nenhuma linha.
 *
 * <p>JPA, consultas nativas e {@code JdbcClient} participam da mesma transação e da mesma conexão.
 */
class TransacaoComEmpresa extends JpaTransactionManager {

	TransacaoComEmpresa(EntityManagerFactory emf) {
		super(emf);
	}

	@Override
	protected void doBegin(Object transaction, TransactionDefinition definition) {
		super.doBegin(transaction, definition);
		EmpresaContexto.atual().ifPresent(empresaId -> definirEmpresa(transaction, empresaId));
	}

	private void definirEmpresa(Object transaction, UUID empresaId) {
		EntityManagerHolder holder = (EntityManagerHolder) TransactionSynchronizationManager
			.getResource(obtainEntityManagerFactory());
		EntityManager em = holder.getEntityManager();
		try {
			em.createNativeQuery("select set_config('app.empresa_id', :empresa, true)")
				.setParameter("empresa", empresaId.toString())
				.getSingleResult();
		}
		catch (RuntimeException erro) {
			EntityTransaction tx = em.getTransaction();
			if (tx.isActive()) {
				tx.rollback();
			}
			doCleanupAfterCompletion(transaction);
			throw new CannotCreateTransactionException("Não foi possível definir a empresa da transação", erro);
		}
	}

}
