package br.com.movia.empresas.internal;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.PlanosDoMovia;
import tools.jackson.databind.json.JsonMapper;

/**
 * Planos e funcionalidades (demanda 050e) pelas tabelas e funções da V80. A leitura do catálogo e dos planos é livre
 * para a aplicação; gravar passa pelas funções privilegiadas; o plano da empresa é lido e mudado no contexto dela.
 */
@Component
class PlanosJdbc implements PlanosDoMovia {

	private final JdbcClient jdbc;
	private final JsonMapper json;
	private final TransactionTemplate leitura;

	PlanosJdbc(JdbcClient jdbc, JsonMapper json, PlatformTransactionManager transacoes) {
		this.jdbc = jdbc;
		this.json = json;
		this.leitura = new TransactionTemplate(transacoes);
		this.leitura.setReadOnly(true);
	}

	@Override
	public List<FuncionalidadeDoCatalogo> funcionalidades() {
		return jdbc.sql("select codigo, nome, descricao, ordem, versao from movia.funcionalidade order by ordem")
			.query((rs, i) -> new FuncionalidadeDoCatalogo(rs.getString("codigo"), rs.getString("nome"),
					rs.getString("descricao"), rs.getInt("ordem"), rs.getInt("versao")))
			.list();
	}

	@Override
	public List<Plano> planos() {
		return jdbc.sql("""
				select p.id, p.nome, p.preco_por_onibus, p.minimo_de_onibus, p.principal, p.ativo, p.observacoes,
				       p.versao,
				       coalesce((select string_agg(pf.funcionalidade, ',' order by f.ordem)
				                   from movia.plano_funcionalidade pf
				                   join movia.funcionalidade f on f.codigo = pf.funcionalidade
				                  where pf.plano_id = p.id), '') as funcionalidades
				  from movia.plano p
				 order by p.preco_por_onibus nulls last, lower(p.nome)""")
			.query((rs, i) -> new Plano(rs.getObject("id", UUID.class), rs.getString("nome"),
					rs.getBigDecimal("preco_por_onibus"), (Integer) rs.getObject("minimo_de_onibus"),
					rs.getBoolean("principal"), rs.getBoolean("ativo"), rs.getString("observacoes"),
					lista(rs.getString("funcionalidades")), rs.getInt("versao")))
			.list();
	}

	@Override
	public Map<UUID, Long> clientesPorPlano() {
		Map<UUID, Long> clientes = new LinkedHashMap<>();
		jdbc.sql("select plano_id, clientes from movia.clientes_por_plano()")
			.query(rs -> {
				clientes.put(rs.getObject("plano_id", UUID.class), rs.getLong("clientes"));
			});
		return clientes;
	}

	@Override
	public boolean gravarPlano(Plano plano, boolean criar, UUID autor, List<Mudanca> mudancas) {
		return Boolean.TRUE.equals(jdbc.sql("""
				select movia.gravar_plano(?, ?, ?, ?, ?, ?, ?, ?::text[], ?, ?, ?::jsonb)""")
			.params(plano.id(), plano.nome(), plano.precoPorOnibus(), plano.minimoDeOnibus(), plano.principal(),
					plano.ativo(), plano.observacoes(), arranjo(plano.funcionalidades()),
					criar ? null : plano.versao(), autor, json.writeValueAsString(mudancas))
			.query(Boolean.class)
			.single());
	}

	@Override
	public boolean gravarFuncionalidade(String codigo, String nome, String descricao, int versao, UUID autor,
			List<Mudanca> mudancas) {
		return Boolean.TRUE.equals(jdbc.sql("select movia.gravar_funcionalidade(?, ?, ?, ?, ?, ?::jsonb)")
			.params(codigo, nome, descricao, versao, autor, json.writeValueAsString(mudancas))
			.query(Boolean.class)
			.single());
	}

	@Override
	public UUID planoDaEmpresa() {
		return jdbc.sql("select plano_id from movia.empresa").query(UUID.class).single();
	}

	@Override
	public boolean definirPlanoDaEmpresa(UUID empresa, UUID plano, UUID autor) {
		if (!EmpresaContexto.atual().filter(empresa::equals).isPresent()) {
			throw new IllegalStateException("A empresa precisa estar no contexto da transação");
		}
		try {
			return Boolean.TRUE.equals(jdbc.sql("select movia.definir_plano_da_empresa(?, ?, ?)")
				.params(empresa, plano, autor)
				.query(Boolean.class)
				.single());
		}
		catch (DataAccessException erro) {
			if (String.valueOf(erro.getMostSpecificCause().getMessage()).contains("plano_inativo")) {
				throw new PlanoInativo(erro);
			}
			throw erro;
		}
	}

	@Override
	public Set<String> funcionalidadesDaEmpresa() {
		if (EmpresaContexto.atual().isEmpty()) {
			return Set.of();
		}
		Set<String> lidas = leitura.execute(s -> lerFuncionalidadesDaEmpresa(jdbc));
		return lidas == null ? Set.of() : lidas;
	}

	/** As funcionalidades do plano da empresa do contexto, na transação aberta (o RLS só mostra a empresa dela). */
	static Set<String> lerFuncionalidadesDaEmpresa(JdbcClient jdbc) {
		return new LinkedHashSet<>(jdbc.sql("""
				select pf.funcionalidade
				  from movia.empresa e
				  join movia.plano_funcionalidade pf on pf.plano_id = e.plano_id""")
			.query(String.class)
			.list());
	}

	private static List<String> lista(String valores) {
		return valores == null || valores.isBlank() ? List.of() : new ArrayList<>(Arrays.asList(valores.split(",")));
	}

	private static String arranjo(List<String> valores) {
		return "{" + String.join(",", valores) + "}";
	}

}
