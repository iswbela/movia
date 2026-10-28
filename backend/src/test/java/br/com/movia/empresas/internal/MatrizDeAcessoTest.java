package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.aop.support.AopUtils;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authorization.AuthorizationManager;
import org.springframework.security.authorization.AuthorizationResult;
import org.springframework.security.authorization.method.PreAuthorizeAuthorizationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.util.SimpleMethodInvocation;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.RequestMappingInfo;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import br.com.movia.teste.BancoComOSeed;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Demanda 050a, CA-1: para cada perfil padrão e para o admin Movia, cada rota da API da gestão tem o mesmo
 * resultado de autorização (liberada ou 403) que tinha antes da troca dos perfis fixos pelas permissões. A
 * matriz esperada fica em {@code src/test/resources/permissoes/matriz-de-acesso.txt}, gerada com o código de
 * antes da 050a; com {@code -Dmovia.gravarMatriz=true}, o teste a regrava (só para conferir a mudança no diff).
 *
 * <p>A autorização é avaliada pelas mesmas regras que a aplicação usa: a da URL (a cadeia de filtros de
 * {@code /api/**}) e o {@code @PreAuthorize} do método ou da classe.
 */
@SpringBootTest
@org.springframework.context.annotation.Import(MatrizDeAcessoTest.Autenticacoes.class)
class MatrizDeAcessoTest {

	/**
	 * Monta a autenticação de cada coluna como a requisição monta: antes da 050a, o papel do perfil fixo (o código
	 * de antes ficou no histórico do git, no commit que gerou a matriz); depois, as permissões lidas do banco do seed
	 * pelo mesmo filtro da aplicação ({@link AcessoDaRequisicaoFilter}).
	 */
	interface AutenticacaoParaAMatriz {

		Authentication de(String coluna, UUID usuario, UUID empresa);

	}

	@org.springframework.boot.test.context.TestConfiguration
	static class Autenticacoes {

		@org.springframework.context.annotation.Bean
		AutenticacaoParaAMatriz autenticacaoParaAMatriz(br.com.movia.empresas.AcessosDaEmpresa acessos) {
			return (coluna, usuario, empresa) -> {
				boolean adminMovia = coluna.equals("admin_movia");
				var acesso = br.com.movia.empresas.EmpresaContexto.executarComo(empresa,
						() -> acessos.daPessoa(usuario, adminMovia));
				var principal = new br.com.movia.empresas.UsuarioLogado(usuario, coluna,
						new br.com.movia.empresas.UsuarioLogado.EmpresaDaSessao(empresa, "HML", "Homologação"),
						adminMovia, acesso);
				return Autoridades.autenticacao(principal);
			};
		}

	}

	static final Path ARQUIVO = Path.of("src/test/resources/permissoes/matriz-de-acesso.txt");

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";

	/** Colunas da matriz: o perfil e a pessoa do seed que o tem na HML. */
	static final Map<String, String> COLUNAS = new LinkedHashMap<>();

	static {
		COLUNAS.put("administrador", "7b3e9d10-5a1c-4c2e-8f00-000000000007");
		COLUNAS.put("diretor", "7b3e9d10-5a1c-4c2e-8f00-000000000001");
		COLUNAS.put("administrativo", "7b3e9d10-5a1c-4c2e-8f00-000000000002");
		COLUNAS.put("trafego", "7b3e9d10-5a1c-4c2e-8f00-000000000003");
		COLUNAS.put("manutencao", "7b3e9d10-5a1c-4c2e-8f00-000000000004");
		COLUNAS.put("cliente", "7b3e9d10-5a1c-4c2e-8f00-000000000005");
		COLUNAS.put("admin_movia", "7b3e9d10-5a1c-4c2e-8f00-000000000006");
	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_matriz_de_acesso");
	}

	@Autowired
	ApplicationContext contexto;

	@Autowired
	@Qualifier("requestMappingHandlerMapping")
	RequestMappingHandlerMapping rotas;

	@Autowired
	List<SecurityFilterChain> cadeias;

	@Autowired
	AutenticacaoParaAMatriz autenticacoes;

	@Test
	void ca1_cadaRotaTemOMesmoResultadoDeAutorizacaoDeAntes() throws IOException {
		String atual = montar();
		if (Boolean.getBoolean("movia.gravarMatriz")) {
			Files.createDirectories(ARQUIVO.getParent());
			Files.writeString(ARQUIVO, atual, StandardCharsets.UTF_8);
		}
		String esperada = Files.readString(ARQUIVO, StandardCharsets.UTF_8);
		assertThat(atual).isEqualTo(esperada);
	}

	String montar() {
		Map<String, Authentication> pessoas = new LinkedHashMap<>();
		COLUNAS.forEach((coluna, usuario) -> pessoas.put(coluna,
				autenticacoes.de(coluna, UUID.fromString(usuario), UUID.fromString(HML))));

		PreAuthorizeAuthorizationManager metodo = new PreAuthorizeAuthorizationManager();
		metodo.setApplicationContext(contexto);

		Map<String, String> linhas = new TreeMap<>();
		for (Map.Entry<RequestMappingInfo, HandlerMethod> rota : rotas.getHandlerMethods().entrySet()) {
			for (String caminho : rota.getKey().getPatternValues()) {
				if (!daGestao(caminho)) {
					continue;
				}
				List<String> verbos = rota.getKey().getMethodsCondition().getMethods().stream().map(Enum::name)
					.sorted().toList();
				for (String verbo : verbos.isEmpty() ? List.of("GET") : verbos) {
					HttpServletRequest pedido = new MockHttpServletRequest(verbo, exemplo(caminho));
					AuthorizationManager<HttpServletRequest> url = cadeiaDe(pedido);
					HandlerMethod h = rota.getValue().createWithResolvedBean();
					List<String> resultado = new ArrayList<>();
					for (Authentication quem : pessoas.values()) {
						boolean liberada = liberada(url.authorize(() -> quem, pedido))
								&& liberada(metodo.authorize(() -> quem, invocacao(h)));
						resultado.add(liberada ? "S" : "N");
					}
					linhas.put(caminho + " " + verbo, "%-7s %-70s %s".formatted(verbo, caminho, String.join(" ", resultado)));
				}
			}
		}
		StringBuilder texto = new StringBuilder();
		texto.append("# Matriz de acesso da API da gestão (demanda 050a, CA-1). S = liberada, N = recusada com 403.\n");
		texto.append("# Gerada com o código de antes da 050a (perfis fixos); depois dela, o resultado precisa ser o mesmo.\n");
		texto.append("# Colunas: ").append(String.join(" ", COLUNAS.keySet())).append('\n');
		linhas.values().forEach(l -> texto.append(l.stripTrailing()).append('\n'));
		return texto.toString();
	}

	static boolean daGestao(String caminho) {
		return caminho.startsWith("/api/") && !caminho.startsWith("/api/sessao") && !caminho.startsWith("/api/publico")
				&& !caminho.startsWith("/api/integracao");
	}

	static String exemplo(String caminho) {
		return caminho.replaceAll("\\{[^}]*}", "00000000-0000-4000-8000-000000000000");
	}

	@SuppressWarnings("unchecked")
	AuthorizationManager<HttpServletRequest> cadeiaDe(HttpServletRequest pedido) {
		SecurityFilterChain cadeia = cadeias.stream().filter(c -> c.matches(pedido)).findFirst().orElseThrow();
		return cadeia.getFilters().stream()
			.filter(AuthorizationFilter.class::isInstance)
			.map(f -> ((AuthorizationFilter) f).getAuthorizationManager())
			.findFirst()
			.orElseThrow();
	}

	static SimpleMethodInvocation invocacao(HandlerMethod h) {
		Object alvo = h.getBean();
		Method m = h.getMethod();
		if (AopUtils.isAopProxy(alvo)) {
			try {
				alvo = ((org.springframework.aop.framework.Advised) alvo).getTargetSource().getTarget();
			}
			catch (Exception e) {
				throw new IllegalStateException(e);
			}
		}
		return new SimpleMethodInvocation(alvo, m);
	}

	static boolean liberada(AuthorizationResult r) {
		return r == null || r.isGranted();
	}

}
