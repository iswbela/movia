package br.com.movia.empresas.internal;

import java.time.Duration;
import java.util.List;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Prazos da sessão e origens liberadas no CORS (RN-13 e RN-14 da demanda 002).
 *
 * @param inatividade sessão sem "Lembrar de mim": termina após este tempo sem uso
 * @param lembrar sessão com "Lembrar de mim": cookie persistente com esta validade
 * @param cookieSeguro envia o cookie só por HTTPS (ligar fora do ambiente local)
 * @param origens origens do frontend aceitas pelo CORS
 */
@ConfigurationProperties("movia.sessao")
public record ConfiguracaoDeSessao(@DefaultValue("10h") Duration inatividade, @DefaultValue("30d") Duration lembrar,
		@DefaultValue("false") boolean cookieSeguro, @DefaultValue("http://localhost:4200") List<String> origens) {
}
