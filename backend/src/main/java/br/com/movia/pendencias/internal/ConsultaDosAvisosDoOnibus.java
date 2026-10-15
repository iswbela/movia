package br.com.movia.pendencias.internal;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.pendencias.AvisosDoOnibus;

/** Os avisos de um ônibus para a aba Problemas da ficha (037c, RN-20), na transação com a empresa do contexto. */
@Service
class ConsultaDosAvisosDoOnibus implements AvisosDoOnibus {

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;

	ConsultaDosAvisosDoOnibus(JdbcClient jdbc, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.transacao = transacao;
	}

	@Override
	public List<AvisoDoOnibus> doOnibus(UUID veiculoId, Instant desde) {
		return transacao.execute(s -> jdbc.sql("""
				select id, categoria, observacao, status, avisada_em, ocorrencia_id, os_id
				  from movia.pendencia
				 where veiculo_id = ? and avisada_em >= ?
				 order by avisada_em desc, id""")
			.param(veiculoId)
			.param(OffsetDateTime.ofInstant(desde, ZoneOffset.UTC))
			.query((rs, i) -> {
				String categoria = rs.getString("categoria");
				return new AvisoDoOnibus(rs.getObject("id", UUID.class), categoria,
						Categoria.doCodigo(categoria).map(c -> c.nome).orElse(categoria), rs.getString("observacao"),
						rs.getString("status"), rs.getObject("avisada_em", OffsetDateTime.class).toInstant(),
						rs.getObject("ocorrencia_id", UUID.class), rs.getObject("os_id", UUID.class));
			})
			.list());
	}

}
