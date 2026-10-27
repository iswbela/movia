package br.com.movia.viagens.internal;

import java.time.LocalDate;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.linhas.ViagensMarcadasDasLinhas;

/**
 * As viagens Programadas de uma linha, para os avisos da ficha da linha (014d, RN-13 e RN-14). Só conta:
 * mudar o molde da linha não mexe em nenhuma viagem. Roda na transação de quem chama, na empresa do
 * contexto (RLS).
 */
@Component
class MarcadasDasLinhas implements ViagensMarcadasDasLinhas {

	private final JdbcClient jdbc;

	MarcadasDasLinhas(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public Marcadas daLinha(UUID linha, LocalDate aPartirDe) {
		return jdbc.sql("""
				select count(*) as total, max(data) as ate from movia.viagem
				 where linha_id = ? and status = 'programada' and excluida_em is null and data >= ?""")
			.param(linha)
			.param(aPartirDe)
			.query((rs, i) -> new Marcadas(rs.getInt("total"), rs.getObject("ate", LocalDate.class)))
			.single();
	}

}
