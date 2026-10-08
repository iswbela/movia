package br.com.movia.empresas.internal;

import java.util.List;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.session.web.http.CookieSerializer;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import br.com.movia.empresas.Perfil;

/**
 * Sessão no servidor com cookie HttpOnly (ADR-017), proteção CSRF para o frontend (cookie
 * XSRF-TOKEN lido pelo Angular), CORS só para a origem configurada e autorização por perfil.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(ConfiguracaoDeSessao.class)
@EnableScheduling
@EnableMethodSecurity
class SegurancaConfig {

	@Bean
	SecurityFilterChain seguranca(HttpSecurity http, RespostasDeSeguranca respostas,
			SecurityContextRepository contextos) throws Exception {
		// O CORS usa o bean corsConfigurationSource abaixo.
		http.cors(Customizer.withDefaults())
			.csrf(c -> c.spa())
			.requestCache(AbstractHttpConfigurer::disable)
			.formLogin(AbstractHttpConfigurer::disable)
			.httpBasic(AbstractHttpConfigurer::disable)
			.logout(AbstractHttpConfigurer::disable)
			.securityContext(s -> s.securityContextRepository(contextos))
			.exceptionHandling(e -> e.authenticationEntryPoint(respostas).accessDeniedHandler(respostas))
			.authorizeHttpRequests(a -> a
				.requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
				.requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
				.requestMatchers(HttpMethod.POST, "/api/sessao/entrar", "/api/sessao/sair").permitAll()
				.requestMatchers("/api/sessao", "/api/sessao/**").authenticated()
				.requestMatchers("/api/**").hasAnyRole(Perfil.papeisDaGestao())
				.anyRequest().denyAll())
			.addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
			.addFilterAfter(new ContextoDaEmpresaFilter(), AuthorizationFilter.class);
		return http.build();
	}

	@Bean
	SecurityContextRepository securityContextRepository() {
		return new HttpSessionSecurityContextRepository();
	}

	@Bean
	PasswordEncoder passwordEncoder() {
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	@Bean
	CorsConfigurationSource corsConfigurationSource(ConfiguracaoDeSessao config) {
		CorsConfiguration cors = new CorsConfiguration();
		cors.setAllowedOrigins(config.origens());
		cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
		cors.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN"));
		cors.setAllowCredentials(true);
		UrlBasedCorsConfigurationSource fonte = new UrlBasedCorsConfigurationSource();
		fonte.registerCorsConfiguration("/api/**", cors);
		return fonte;
	}

	@Bean
	CookieSerializer cookieSerializer(ConfiguracaoDeSessao config) {
		return new CookieDeSessao(config);
	}

}
