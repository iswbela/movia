package br.com.movia.auditoria;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Marca uma entidade JPA cujo histórico é gravado: criação, alteração (antes → depois de cada
 * campo que mudou) e exclusão, com autor, instante e motivo (ADR-019).
 */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface Auditavel {

	/** Nome da entidade no histórico, ex.: {@code "onibus"}. */
	String value();

}
