package br.com.movia.auditoria.internal;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import org.hibernate.event.spi.PostDeleteEvent;
import org.hibernate.event.spi.PostDeleteEventListener;
import org.hibernate.event.spi.PostInsertEvent;
import org.hibernate.event.spi.PostInsertEventListener;
import org.hibernate.event.spi.PostUpdateEvent;
import org.hibernate.event.spi.PostUpdateEventListener;
import org.hibernate.persister.entity.EntityPersister;
import org.springframework.stereotype.Component;

import br.com.movia.auditoria.Auditavel;
import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.Sensivel;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Grava no histórico a criação, a alteração (só os campos que mudaram) e a exclusão de toda
 * entidade com {@link Auditavel}, dentro do flush do Hibernate, na mesma transação (ADR-019).
 */
@Component
class OuvinteDeEntidades implements PostInsertEventListener, PostUpdateEventListener, PostDeleteEventListener {

	private final GravadorDeHistorico gravador;
	private final Map<Class<?>, Set<String>> sensiveisPorClasse = new ConcurrentHashMap<>();

	OuvinteDeEntidades(GravadorDeHistorico gravador) {
		this.gravador = gravador;
	}

	@Override
	public void onPostInsert(PostInsertEvent evento) {
		Auditavel auditavel = auditavel(evento.getPersister());
		if (auditavel == null) {
			return;
		}
		String[] nomes = evento.getPersister().getPropertyNames();
		List<Alteracao> alteracoes = new ArrayList<>();
		for (int i = 0; i < nomes.length; i++) {
			if (!ehVersao(evento.getPersister(), i)) {
				alteracoes.add(alteracao(evento.getPersister(), nomes[i], null, evento.getState()[i]));
			}
		}
		gravar(auditavel, evento.getId(), Operacao.CRIACAO, alteracoes);
	}

	@Override
	public void onPostUpdate(PostUpdateEvent evento) {
		Auditavel auditavel = auditavel(evento.getPersister());
		if (auditavel == null) {
			return;
		}
		String[] nomes = evento.getPersister().getPropertyNames();
		Object[] antes = evento.getOldState();
		Object[] depois = evento.getState();
		List<Alteracao> alteracoes = new ArrayList<>();
		for (int i = 0; i < nomes.length; i++) {
			if (ehVersao(evento.getPersister(), i)) {
				continue;
			}
			Object anterior = antes == null ? null : antes[i];
			if (antes != null && Objects.equals(texto(anterior), texto(depois[i]))) {
				continue;
			}
			alteracoes.add(alteracao(evento.getPersister(), nomes[i], anterior, depois[i]));
		}
		if (alteracoes.isEmpty()) {
			return;
		}
		gravar(auditavel, evento.getId(), Operacao.ALTERACAO, alteracoes);
	}

	@Override
	public void onPostDelete(PostDeleteEvent evento) {
		Auditavel auditavel = auditavel(evento.getPersister());
		if (auditavel == null) {
			return;
		}
		String[] nomes = evento.getPersister().getPropertyNames();
		List<Alteracao> alteracoes = new ArrayList<>();
		for (int i = 0; i < nomes.length; i++) {
			if (!ehVersao(evento.getPersister(), i)) {
				alteracoes.add(alteracao(evento.getPersister(), nomes[i], evento.getDeletedState()[i], null));
			}
		}
		gravar(auditavel, evento.getId(), Operacao.EXCLUSAO, alteracoes);
	}

	@Override
	public boolean requiresPostCommitHandling(EntityPersister persister) {
		return false;
	}

	private void gravar(Auditavel auditavel, Object id, Operacao padrao, List<Alteracao> alteracoes) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Alteração auditável sem empresa no contexto"));
		var contexto = Auditoria.contextoAtual();
		Operacao operacao = contexto.map(Auditoria.Contexto::operacao).filter(Objects::nonNull).orElse(padrao);
		String motivo = contexto.map(Auditoria.Contexto::motivo).orElse(null);
		Map<String, String> detalhe = contexto.map(Auditoria.Contexto::detalhe).filter(d -> !d.isEmpty()).orElse(null);
		gravador.gravar(new GravadorDeHistorico.Registro(empresa, Instant.now(), GravadorDeHistorico.autorAtual(),
				auditavel.value(), (UUID) id, operacao, alteracoes, detalhe, motivo));
	}

	private Alteracao alteracao(EntityPersister persister, String campo, Object antes, Object depois) {
		if (sensiveis(persister.getMappedClass()).contains(campo)) {
			return new Alteracao(campo, null, null, true);
		}
		return new Alteracao(campo, texto(antes), texto(depois), false);
	}

	/** A coluna de versão (controle de edição simultânea) não é dado do negócio e não vai para o histórico. */
	private static boolean ehVersao(EntityPersister persister, int indice) {
		return persister.isVersioned() && persister.getPropertyNames()[indice]
			.equals(persister.getVersionMapping().getVersionAttribute().getAttributeName());
	}

	private static Auditavel auditavel(EntityPersister persister) {
		return persister.getMappedClass().getAnnotation(Auditavel.class);
	}

	private Set<String> sensiveis(Class<?> classe) {
		return sensiveisPorClasse.computeIfAbsent(classe, c -> {
			Set<String> nomes = new HashSet<>();
			for (Class<?> atual = c; atual != null && atual != Object.class; atual = atual.getSuperclass()) {
				for (Field campo : atual.getDeclaredFields()) {
					if (campo.isAnnotationPresent(Sensivel.class)) {
						nomes.add(campo.getName());
					}
				}
			}
			return Set.copyOf(nomes);
		});
	}

	static String texto(Object valor) {
		if (valor == null) {
			return null;
		}
		if (valor instanceof BigDecimal numero) {
			return numero.stripTrailingZeros().toPlainString();
		}
		if (valor instanceof Enum<?> e) {
			return e.name();
		}
		return valor.toString();
	}

}
