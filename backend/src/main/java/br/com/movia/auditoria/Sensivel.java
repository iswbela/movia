package br.com.movia.auditoria;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Campo cujo valor nunca vai para o histórico nem para o log: aparece só como "valor alterado"
 * (LGPD, RN-8 da demanda 003). Ex.: CPF, CNH, exame toxicológico.
 */
@Target(ElementType.FIELD)
@Retention(RetentionPolicy.RUNTIME)
public @interface Sensivel {
}
