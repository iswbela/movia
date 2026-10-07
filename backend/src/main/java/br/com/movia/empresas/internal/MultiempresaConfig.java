package br.com.movia.empresas.internal;

import jakarta.persistence.EntityManagerFactory;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.transaction.PlatformTransactionManager;

@Configuration(proxyBeanMethods = false)
class MultiempresaConfig {

	@Bean
	PlatformTransactionManager transactionManager(EntityManagerFactory emf) {
		return new TransacaoComEmpresa(emf);
	}

}
