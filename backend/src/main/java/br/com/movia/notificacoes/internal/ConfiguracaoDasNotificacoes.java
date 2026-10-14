package br.com.movia.notificacoes.internal;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** As propriedades do resumo diário e do servidor de e-mail (020). */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties({ ConfiguracaoDoResumo.class, ConfiguracaoDoEmail.class })
class ConfiguracaoDasNotificacoes {

}
