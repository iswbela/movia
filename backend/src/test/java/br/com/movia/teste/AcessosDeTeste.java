package br.com.movia.teste;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;

/**
 * O acesso de cada perfil padrão (demanda 050a, RN-1 e RN-4), para os testes sem banco. É a mesma lista da função
 * {@code movia.criar_perfis_padrao} (V74); {@code PermissoesComOSeedTest} confere que as duas não se separam.
 */
public final class AcessosDeTeste {

	/** Código, nome e permissões de cada perfil padrão da gestão; o Administrador tem todo o catálogo. */
	public static final Map<String, Set<String>> PERMISSOES_PADRAO = new LinkedHashMap<>();
	public static final Map<String, String> NOMES = new LinkedHashMap<>();

	static {
		NOMES.put("administrador", "Administrador");
		NOMES.put("diretor", "Diretor");
		NOMES.put("administrativo", "Administrativo");
		NOMES.put("trafego", "Tráfego");
		NOMES.put("manutencao", "Manutenção");
		NOMES.put("motorista", "Motorista");
		NOMES.put("cliente", "Cliente");
		PERMISSOES_PADRAO.put("administrador", Set.of());
		PERMISSOES_PADRAO.put("diretor", Set.of("acessar_onibus", "acessar_operadores", "registrar_ausencias",
				"mostrar_dados_sensiveis", "acessar_alertas", "reportar_problema", "tratar_avisos", "conferir_prazos",
				"acessar_escala", "alterar_escala", "acessar_viagens", "alterar_viagens", "excluir_viagens_realizadas",
				"acessar_ocorrencias", "receber_resumo_diario", "acessar_clientes", "editar_contratos", "editar_linhas",
				"acessar_medicoes", "conduzir_medicoes", "acessar_relatorios", "acessar_manutencao", "gerar_os",
				"acessar_mapa", "acessar_financeiro", "lancar_contas", "acessar_rentabilidade", "acessar_fadiga",
				"tratar_fadiga", "acessar_ponto"));
		PERMISSOES_PADRAO.put("administrativo", Set.of("acessar_onibus", "acessar_operadores",
				"mostrar_dados_sensiveis", "acessar_alertas", "reportar_problema", "tratar_avisos", "acessar_escala",
				"acessar_viagens", "acessar_ocorrencias", "receber_resumo_diario", "acessar_clientes", "editar_contratos",
				"acessar_medicoes", "conduzir_medicoes", "acessar_relatorios", "acessar_manutencao", "acessar_mapa",
				"acessar_financeiro", "lancar_contas", "acessar_rentabilidade", "acessar_fadiga", "acessar_ponto",
				"ajustar_ponto", "fechar_mes_do_ponto"));
		PERMISSOES_PADRAO.put("trafego", Set.of("acessar_onibus", "acessar_operadores", "registrar_ausencias",
				"mostrar_dados_sensiveis", "acessar_alertas", "reportar_problema", "tratar_avisos", "acessar_escala",
				"alterar_escala", "acessar_viagens", "alterar_viagens", "acessar_ocorrencias", "receber_resumo_diario",
				"acessar_clientes", "editar_linhas", "acessar_relatorios", "acessar_manutencao", "acessar_mapa",
				"acessar_fadiga", "tratar_fadiga"));
		PERMISSOES_PADRAO.put("manutencao", Set.of("acessar_onibus", "mostrar_dados_sensiveis", "acessar_alertas",
				"reportar_problema", "tratar_avisos", "acessar_ocorrencias", "receber_resumo_diario",
				"acessar_manutencao", "gerar_os"));
		PERMISSOES_PADRAO.put("motorista", Set.of());
		PERMISSOES_PADRAO.put("cliente", Set.of());
	}

	private AcessosDeTeste() {
	}

	/** O acesso de quem tem só este perfil padrão. */
	public static Acesso doPerfil(String codigo) {
		return dosPerfis(codigo);
	}

	/** O acesso de quem tem estes perfis padrão (a união, RN-5). */
	public static Acesso dosPerfis(String... codigos) {
		List<Acesso.PerfilGravado> perfis = java.util.Arrays.stream(codigos)
			.map(c -> new Acesso.PerfilGravado(c, NOMES.get(c), c.equals("administrador"),
					!c.equals("motorista") && !c.equals("cliente"), PERMISSOES_PADRAO.get(c)))
			.toList();
		return Acesso.dosPerfis(perfis, Permissao.catalogo());
	}

	public static Acesso adminMovia() {
		return Acesso.adminMovia(Permissao.catalogo());
	}

}
