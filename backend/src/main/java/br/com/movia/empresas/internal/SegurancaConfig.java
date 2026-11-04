package br.com.movia.empresas.internal;

import java.util.List;
import java.util.Map;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.session.web.http.CookieSerializer;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import br.com.movia.empresas.AcessosDaEmpresa;

/**
 * Sessão no servidor com cookie HttpOnly (ADR-017), proteção CSRF para o frontend (cookie
 * XSRF-TOKEN lido pelo Angular), CORS só para a origem configurada e autorização por permissão (demanda 050a): as
 * permissões de quem está na sessão são lidas do banco a cada requisição, antes da autorização.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(ConfiguracaoDeSessao.class)
@EnableScheduling
@EnableMethodSecurity
class SegurancaConfig {

	/**
	 * Único papel da sessão aberta com a senha provisória (RN-4 da 009): só cria a senha e sai. Não
	 * tem {@code ROLE_AUTENTICADO} nem perfil de empresa.
	 */
	static final String PAPEL_SENHA_PROVISORIA = "ROLE_SENHA_PROVISORIA";

	/**
	 * Único papel da sessão aberta com a senha de quem cadastrou a verificação em duas etapas (SCRUM-7): só informa o
	 * código do aplicativo e sai.
	 */
	static final String PAPEL_CODIGO_PENDENTE = "ROLE_CODIGO_PENDENTE";

	/**
	 * Papel da sessão de um admin do sistema dentro de uma empresa (demanda 046): só ele abre os clientes e os
	 * admins do sistema. Vem junto das permissões do perfil Administrador, que ele tem em toda empresa (050a, RN-7).
	 */
	static final String PAPEL_ADMIN_DO_SISTEMA = "ROLE_ADMIN_DO_SISTEMA";

	/** Algoritmo das senhas gravadas a partir da 009: PBKDF2, sem o limite de 72 bytes do bcrypt. */
	static final String HASH_DAS_SENHAS = "pbkdf2@SpringSecurity_v5_8";

	@Bean
	SecurityFilterChain seguranca(HttpSecurity http, RespostasDeSeguranca respostas,
			SecurityContextRepository contextos, AcessosDaEmpresa acessos) throws Exception {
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
				// O link público do resumo diário (020, RN-9): sem login; a empresa vem só do código assinado.
				.requestMatchers(HttpMethod.GET, "/api/publico/resumos/*").permitAll()
				.requestMatchers(HttpMethod.POST, "/api/sessao/senha").hasRole("SENHA_PROVISORIA")
				.requestMatchers(HttpMethod.POST, "/api/sessao/codigo").hasRole("CODIGO_PENDENTE")
				.requestMatchers("/api/sessao", "/api/sessao/**").hasRole("AUTENTICADO")
				// A gestão: quem tem um perfil que entra nela (Motorista e Cliente, da fase 2, não entram). Cada rota
				// pede, além disso, a permissão dela no @PreAuthorize (050a).
				.requestMatchers("/api/**").hasAuthority(Autoridades.PAPEL_GESTAO)
				.anyRequest().denyAll())
			.addFilterAfter(new CsrfCookieFilter(), CsrfFilter.class)
			.addFilterBefore(new AcessoDaRequisicaoFilter(acessos), AuthorizationFilter.class)
			.addFilterBefore(new ClienteDaTelaFilter(), AuthorizationFilter.class)
			.addFilterAfter(new ContextoDaEmpresaFilter(), AuthorizationFilter.class);
		return http.build();
	}

	@Bean
	SecurityContextRepository securityContextRepository() {
		return new HttpSessionSecurityContextRepository();
	}

	/**
	 * Senhas novas em PBKDF2 (a RN-3 da 009 aceita até 128 caracteres, e o bcrypt recusa mais de 72
	 * bytes); os hashes bcrypt já gravados continuam valendo pelo prefixo {@code {bcrypt}}.
	 */
	@Bean
	PasswordEncoder passwordEncoder() {
		return new DelegatingPasswordEncoder(HASH_DAS_SENHAS,
				Map.of(HASH_DAS_SENHAS, Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8(), "bcrypt",
						new BCryptPasswordEncoder()));
	}

	@Bean
	CorsConfigurationSource corsConfigurationSource(ConfiguracaoDeSessao config) {
		CorsConfiguration cors = new CorsConfiguration();
		cors.setAllowedOrigins(config.origens());
		cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE"));
		cors.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN", ClienteDaTelaFilter.CABECALHO));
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
