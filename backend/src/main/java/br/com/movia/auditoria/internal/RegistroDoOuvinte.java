package br.com.movia.auditoria.internal;

import jakarta.persistence.EntityManagerFactory;

import org.hibernate.engine.spi.SessionFactoryImplementor;
import org.hibernate.event.service.spi.EventListenerRegistry;
import org.hibernate.event.spi.EventType;
import org.springframework.stereotype.Component;

/** Liga o {@link OuvinteDeEntidades} aos eventos do Hibernate na subida da aplicação. */
@Component
class RegistroDoOuvinte {

	RegistroDoOuvinte(EntityManagerFactory emf, OuvinteDeEntidades ouvinte) {
		EventListenerRegistry registro = emf.unwrap(SessionFactoryImplementor.class)
			.getServiceRegistry()
			.requireService(EventListenerRegistry.class);
		registro.appendListeners(EventType.POST_INSERT, ouvinte);
		registro.appendListeners(EventType.POST_UPDATE, ouvinte);
		registro.appendListeners(EventType.POST_DELETE, ouvinte);
	}

}
