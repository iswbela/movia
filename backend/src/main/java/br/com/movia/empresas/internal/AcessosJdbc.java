package br.com.movia.empresas.internal;

import java.util.Arrays;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.AcessosDaEmpresa;
import br.com.movia.empresas.Permissao;

/**
 * Lê os perfis do vínculo ativo da pessoa na empresa do contexto, com as permissões de cada um (demanda 050a), e as
 * funcionalidades do plano da empresa (demanda 050e). As tabelas de perfis, vínculos e a empresa têm RLS: a leitura
 * só vê a empresa do contexto, e sem contexto ninguém tem acesso.
 */
@Component
class AcessosJdbc implements AcessosDaEmpresa {

	private final JdbcClient jdbc;
	private final TransactionTemplate leitura;
	private final List<String> catalogo;

	@org.springframework.beans.factory.annotation.Autowired
	AcessosJdbc(JdbcClient jdbc, PlatformTransactionManager transacoes) {
		this(jdbc, transacoes, Permissao.catalogo());
	}

	/** Com outro catálogo: o teste do CA-7 acrescenta uma permissão sem mexer em nada mais. */
	AcessosJdbc(JdbcClient jdbc, PlatformTransactionManager transacoes, List<String> catalogo) {
		this.jdbc = jdbc;
		this.leitura = new TransactionTemplate(transacoes);
		this.leitura.setReadOnly(true);
		this.catalogo = List.copyOf(catalogo);
	}

	@Override
	public Acesso daPessoa(UUID usuarioId, boolean adminMovia) {
		Lidos lidos = leitura.execute(s -> new Lidos(PlanosJdbc.lerFuncionalidadesDaEmpresa(jdbc),
				adminMovia ? List.of() : perfisDoVinculo(usuarioId)));
		if (lidos == null) {
			return Acesso.NENHUM;
		}
		// Plano ∩ perfis (050e, RN-13): o catálogo de cada um fica limitado às funcionalidades do plano do cliente.
		if (adminMovia) {
			return Acesso.adminMovia(catalogo, lidos.funcionalidades());
		}
		return lidos.perfis().isEmpty() ? Acesso.NENHUM
				: Acesso.dosPerfis(lidos.perfis(), catalogo, lidos.funcionalidades());
	}

	/** O que a leitura traz numa transação só: as funcionalidades do plano e os perfis do vínculo. */
	private record Lidos(Set<String> funcionalidades, List<Acesso.PerfilGravado> perfis) {
	}

	private List<Acesso.PerfilGravado> perfisDoVinculo(UUID usuarioId) {
		return jdbc.sql("""
				select p.codigo, p.nome, p.administrador, p.acessa_gestao,
				       coalesce(string_agg(pp.permissao, ',' order by pp.permissao), '') as permissoes
				  from movia.vinculo v
				  join movia.vinculo_perfil vp on vp.vinculo_id = v.id
				  join movia.perfil p on p.id = vp.perfil_id
				  left join movia.perfil_permissao pp on pp.perfil_id = p.id
				 where v.usuario_id = ? and v.ativo
				 group by p.id, p.codigo, p.nome, p.administrador, p.acessa_gestao, p.ordem
				 order by p.ordem, p.nome""")
			.param(usuarioId)
			.query((rs, i) -> new Acesso.PerfilGravado(rs.getString("codigo"), rs.getString("nome"),
					rs.getBoolean("administrador"), rs.getBoolean("acessa_gestao"), codigos(rs.getString("permissoes"))))
			.list();
	}

	private static Set<String> codigos(String lista) {
		return lista == null || lista.isBlank() ? Set.of()
				: Arrays.stream(lista.split(",")).collect(Collectors.toUnmodifiableSet());
	}

}
