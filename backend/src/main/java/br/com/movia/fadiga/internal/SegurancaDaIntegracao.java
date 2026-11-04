package br.com.movia.fadiga.internal;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Funcionalidade;
import br.com.movia.empresas.PlanosDoMovia;

/**
 * Cadeia própria da API do fornecedor (demanda 045, RN-10), antes da cadeia da gestão: sem sessão, sem CSRF (não
 * há cookie) e só com a chave em {@code Authorization: Bearer}. O banco guarda o hash SHA-256 da chave, e a função
 * privilegiada devolve só a empresa dela; a empresa fica no contexto de isolamento durante toda a requisição.
 */
@Configuration(proxyBeanMethods = false)
class SegurancaDaIntegracao {

	static final String PAPEL = "INTEGRACAO_FADIGA";

	@Bean
	@Order(1)
	SecurityFilterChain integracaoDaFadiga(HttpSecurity http, JdbcClient jdbc, PlanosDoMovia planos) throws Exception {
		http.securityMatcher("/api/integracao/**")
			.csrf(AbstractHttpConfigurer::disable)
			.cors(AbstractHttpConfigurer::disable)
			.requestCache(AbstractHttpConfigurer::disable)
			.formLogin(AbstractHttpConfigurer::disable)
			.httpBasic(AbstractHttpConfigurer::disable)
			.logout(AbstractHttpConfigurer::disable)
			.sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
			.authorizeHttpRequests(a -> a.requestMatchers("/api/integracao/fadiga/**").hasRole(PAPEL)
				.anyRequest().denyAll())
			.addFilterBefore(new FiltroDaChave(jdbc, planos), AuthorizationFilter.class);
		return http.build();
	}

	/** SHA-256 em hexadecimal minúsculo, como em {@code fadiga_integracao.chave_hash}. */
	static String hash(String chave) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(chave.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}

	/**
	 * Confere a chave e roda o resto da cadeia na empresa dela; sem chave válida, 401 sem detalhe. Cliente sem a
	 * funcionalidade Fadiga no plano: 403 "Funcionalidade fora do plano." e nada é gravado (050e, RN-16).
	 */
	static final class FiltroDaChave extends OncePerRequestFilter {

		static final String FORA_DO_PLANO = "Funcionalidade fora do plano.";

		private final JdbcClient jdbc;
		private final PlanosDoMovia planos;

		FiltroDaChave(JdbcClient jdbc, PlanosDoMovia planos) {
			this.jdbc = jdbc;
			this.planos = planos;
		}

		@Override
		protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
				throws ServletException, IOException {
			String cabecalho = request.getHeader("Authorization");
			UUID empresa = null;
			if (cabecalho != null && cabecalho.startsWith("Bearer ") && cabecalho.length() > 7
					&& cabecalho.length() <= 300) {
				empresa = jdbc.sql("select movia.empresa_da_integracao_fadiga(?)")
					.param(hash(cabecalho.substring(7).strip()))
					.query(UUID.class)
					.optional()
					.orElse(null);
			}
			if (empresa == null) {
				response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
				response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
				response.getWriter().write("{\"status\":401,\"title\":\"Chave de integração inválida.\"}");
				return;
			}
			if (!EmpresaContexto.executarComo(empresa, planos::funcionalidadesDaEmpresa)
				.contains(Funcionalidade.FADIGA.codigo())) {
				response.setStatus(HttpServletResponse.SC_FORBIDDEN);
				response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
				response.setCharacterEncoding("UTF-8");
				response.getWriter().write("{\"status\":403,\"title\":\"" + FORA_DO_PLANO + "\"}");
				return;
			}
			SecurityContextHolder.getContext()
				.setAuthentication(UsernamePasswordAuthenticationToken.authenticated("integracao:" + empresa, null,
						List.of(new SimpleGrantedAuthority("ROLE_" + PAPEL))));
			try {
				EmpresaContexto.executarComo(empresa, () -> {
					try {
						chain.doFilter(request, response);
					}
					catch (IOException | ServletException e) {
						throw new FalhaNaCadeia(e);
					}
				});
			}
			catch (FalhaNaCadeia falha) {
				if (falha.getCause() instanceof IOException io) {
					throw io;
				}
				throw (ServletException) falha.getCause();
			}
			finally {
				SecurityContextHolder.clearContext();
			}
		}

	}

	private static final class FalhaNaCadeia extends RuntimeException {

		FalhaNaCadeia(Exception causa) {
			super(causa);
		}

	}

}
