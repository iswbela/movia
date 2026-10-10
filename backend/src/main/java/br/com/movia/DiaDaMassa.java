package br.com.movia;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.Map;

import org.springframework.boot.flyway.autoconfigure.FlywayConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * O "D" das datas relativas dos seeds do perfil local (demanda 018b, RN-18 a RN-20): o placeholder
 * {@code ${diaDaMassa}} vale o dia de hoje em São Paulo, salvo quando já vem configurado
 * ({@code spring.flyway.placeholders.diaDaMassa}, como nos testes, com o dia da massa). Como o Flyway
 * calcula o checksum dos scripts repetíveis depois de trocar os placeholders, os seeds que usam o D só
 * são reaplicados quando o conteúdo deles muda ou na primeira subida de um dia novo. As migrações
 * versionadas não usam o placeholder.
 */
@Configuration(proxyBeanMethods = false)
class DiaDaMassa {

	static final String PLACEHOLDER = "diaDaMassa";
	private static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Bean
	FlywayConfigurationCustomizer diaDaMassaNosSeeds() {
		return configuracao -> {
			Map<String, String> placeholders = new HashMap<>(configuracao.getPlaceholders());
			placeholders.putIfAbsent(PLACEHOLDER, LocalDate.now(FUSO).toString());
			configuracao.placeholders(placeholders);
		};
	}

}
