package br.com.movia.empresas.internal;

import java.util.Arrays;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.PerfisDaEmpresa;

/** {@link PerfisDaEmpresa} com SQL, sob o RLS das tabelas de perfis (V74). */
@Component
class PerfisJdbc implements PerfisDaEmpresa {

	private static final String SELECT = """
			select p.id, p.codigo, p.nome, p.descricao, p.ordem, p.padrao, p.administrador, p.acessa_gestao, p.versao,
			       coalesce((select string_agg(pp.permissao, ',' order by pp.permissao)
			                   from movia.perfil_permissao pp where pp.perfil_id = p.id), '') as permissoes
			  from movia.perfil p
			 where p.empresa_id = movia.empresa_atual()""";

	private final JdbcClient jdbc;

	PerfisJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public List<PerfilDaEmpresa> listar() {
		return jdbc.sql(SELECT + " order by p.ordem, lower(p.nome)").query((rs, i) -> ler(rs)).list();
	}

	@Override
	public Optional<PerfilDaEmpresa> doCodigo(String codigo) {
		return jdbc.sql(SELECT + " and p.codigo = ?").param(codigo).query((rs, i) -> ler(rs)).optional();
	}

	@Override
	public UUID criar(String codigo, String nome, String descricao, int ordem, Collection<String> permissoes) {
		UUID id = UUID.randomUUID();
		UUID empresa = EmpresaContexto.atual().orElseThrow(() -> new IllegalStateException("Perfil sem empresa"));
		jdbc.sql("""
				insert into movia.perfil (id, empresa_id, codigo, nome, descricao, ordem)
				values (?, ?, ?, ?, ?, ?)""").params(id, empresa, codigo, nome, descricao, ordem).update();
		gravarPermissoes(empresa, id, permissoes);
		return id;
	}

	@Override
	public void alterar(String codigo, String nome, String descricao, Collection<String> permissoes) {
		PerfilDaEmpresa p = doCodigo(codigo).orElseThrow(() -> new IllegalStateException("Perfil sumiu: " + codigo));
		jdbc.sql("update movia.perfil set nome = ?, descricao = ?, versao = versao + 1 where id = ?")
			.params(nome, descricao, p.id())
			.update();
		jdbc.sql("delete from movia.perfil_permissao where perfil_id = ?").param(p.id()).update();
		UUID empresa = EmpresaContexto.atual().orElseThrow(() -> new IllegalStateException("Perfil sem empresa"));
		gravarPermissoes(empresa, p.id(), permissoes);
	}

	@Override
	public void excluir(String codigo) {
		jdbc.sql("delete from movia.perfil where codigo = ? and empresa_id = movia.empresa_atual()").param(codigo).update();
	}

	@Override
	public Map<String, Uso> uso() {
		Map<String, Uso> uso = new LinkedHashMap<>();
		jdbc.sql("select codigo, ativos, todos from movia.uso_dos_perfis()")
			.query((rs, i) -> Map.entry(rs.getString("codigo"), new Uso(rs.getLong("ativos"), rs.getLong("todos"))))
			.list()
			.forEach(e -> uso.put(e.getKey(), e.getValue()));
		return uso;
	}

	private void gravarPermissoes(UUID empresa, UUID perfil, Collection<String> permissoes) {
		for (String permissao : permissoes) {
			jdbc.sql("insert into movia.perfil_permissao (empresa_id, perfil_id, permissao) values (?, ?, ?)")
				.params(empresa, perfil, permissao)
				.update();
		}
	}

	private static PerfilDaEmpresa ler(java.sql.ResultSet rs) throws java.sql.SQLException {
		String lista = rs.getString("permissoes");
		return new PerfilDaEmpresa(rs.getObject("id", UUID.class), rs.getString("codigo"), rs.getString("nome"),
				rs.getString("descricao"), rs.getInt("ordem"), rs.getBoolean("padrao"), rs.getBoolean("administrador"),
				rs.getBoolean("acessa_gestao"), rs.getInt("versao"),
				lista.isEmpty() ? List.of() : Arrays.asList(lista.split(",")));
	}

}
