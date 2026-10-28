package br.com.movia.usuarios.internal;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Os perfis de cada vínculo (demanda 050a, RN-5), na tabela {@code vinculo_perfil}: um ou mais, nunca zero. Os perfis
 * são os da empresa do vínculo ({@code movia.perfil}), achados pelo código. Roda na transação e na empresa do contexto
 * de quem chama (RLS).
 */
@Component
class PerfisDosVinculos {

	/** CA-6: o vínculo sem perfil é recusado aqui, e o banco também o recusa no fim da transação. */
	static final String SEM_PERFIL = "Escolha pelo menos um perfil";

	private final JdbcClient jdbc;

	PerfisDosVinculos(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Os códigos dos perfis do vínculo, na ordem da lista de perfis. */
	List<String> doVinculo(UUID vinculo) {
		return jdbc.sql("""
				select p.codigo
				  from movia.vinculo_perfil vp
				  join movia.perfil p on p.id = vp.perfil_id
				 where vp.vinculo_id = ?
				 order by p.ordem, p.nome""")
			.param(vinculo)
			.query(String.class)
			.list();
	}

	/** O primeiro perfil do vínculo: o que o seletor de um perfil mostra (RN-12); nulo sem perfil. */
	String principal(UUID vinculo) {
		List<String> perfis = doVinculo(vinculo);
		return perfis.isEmpty() ? null : perfis.getFirst();
	}

	/** Grava os perfis do vínculo novo (o vínculo já foi gravado nesta transação). */
	void definir(Vinculo vinculo, List<String> codigos) {
		gravar(vinculo, codigos);
	}

	/**
	 * Troca os perfis do vínculo e sobe a versão dele, só se ainda é a lida (edição simultânea, 010 RN-11): os
	 * perfis não ficam na linha do vínculo, e a versão continua sendo a dele.
	 */
	void trocar(Vinculo vinculo, List<String> codigos) {
		int mudou = jdbc.sql("update movia.vinculo set versao = versao + 1 where id = ? and versao = ?")
			.params(vinculo.getId(), vinculo.getVersao())
			.update();
		if (mudou == 0) {
			throw new OptimisticLockingFailureException("O vínculo mudou enquanto era editado");
		}
		gravar(vinculo, codigos);
	}

	private void gravar(Vinculo vinculo, List<String> codigos) {
		if (codigos == null || codigos.isEmpty() || codigos.stream().anyMatch(c -> c == null || c.isBlank())) {
			throw ProblemaDeUsuarios.invalido(SEM_PERFIL);
		}
		List<String> unicos = codigos.stream().distinct().toList();
		Map<String, UUID> perfis = jdbc.sql("select codigo, id from movia.perfil where codigo in (:codigos)")
			.param("codigos", unicos)
			.query((rs, i) -> Map.entry(rs.getString("codigo"), rs.getObject("id", UUID.class)))
			.list()
			.stream()
			.collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
		if (perfis.size() != unicos.size()) {
			throw ProblemaDeUsuarios.invalido(SEM_PERFIL);
		}
		jdbc.sql("delete from movia.vinculo_perfil where vinculo_id = ?").param(vinculo.getId()).update();
		for (String codigo : unicos) {
			jdbc.sql("insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id) values (?, ?, ?)")
				.params(vinculo.getEmpresaId(), vinculo.getId(), perfis.get(codigo))
				.update();
		}
	}

}
