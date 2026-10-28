package br.com.movia.ocorrencias.internal;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;
import br.com.movia.ocorrencias.OcorrenciasDaEmpresa.Resumo;
import br.com.movia.ocorrencias.OcorrenciasDoOnibus;
import br.com.movia.pendencias.AvisosDasOcorrencias;
import br.com.movia.pendencias.AvisosDasOcorrencias.AvisoDaOcorrencia;

/**
 * As ocorrências de um ônibus para a aba Problemas da ficha (037c, RN-20), com a descrição. Sem viagem,
 * linha nem motorista: a aba só mostra a data, o tipo, o número, a descrição e o status.
 */
@Service
class ConsultaDasOcorrenciasDoOnibus implements OcorrenciasDoOnibus {

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final AvisosDasOcorrencias avisos;

	ConsultaDasOcorrenciasDoOnibus(JdbcClient jdbc, TransactionTemplate transacao, AvisosDasOcorrencias avisos) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.avisos = avisos;
	}

	@Override
	public List<ComDescricao> doOnibus(UUID veiculoId, LocalDate desde, Acesso acesso) {
		boolean manutencao = !acesso.pode(Permissao.ACESSAR_OPERADORES);
		return transacao.execute(s -> {
			Map<UUID, AvisoDaOcorrencia> ligados = avisos.porOcorrencia();
			return jdbc.sql("""
					select o.id, o.numero, o.data_hora, o.tipo, o.gravidade, o.status, o.descricao, o.veiculo_id,
					       o.os_id, ve.prefixo as veiculo, o.responsavel
					  from movia.ocorrencia o
					  left join movia.veiculo ve on ve.id = o.veiculo_id
					 where o.veiculo_id = ?
					   and (o.data_hora at time zone 'America/Sao_Paulo')::date >= ?"""
					+ (manutencao ? " and o.tipo in ('quebra', 'avaria')" : "")
					+ " order by o.data_hora desc, o.numero desc")
				.param(veiculoId)
				.param(desde)
				.query((rs, i) -> {
					ZonedDateTime quando = rs.getObject("data_hora", OffsetDateTime.class)
						.atZoneSameInstant(ServicoDeOcorrencias.FUSO);
					Resumo resumo = new Resumo(rs.getObject("id", UUID.class), rs.getString("numero"),
							quando.toLocalDate(), quando.format(HORA), rs.getString("tipo"), rs.getString("gravidade"),
							rs.getString("status"), rs.getObject("veiculo_id", UUID.class), rs.getString("veiculo"), null,
							null, null, rs.getString("responsavel"));
					return new ComDescricao(ServicoDeOcorrencias.comAviso(resumo, ligados), rs.getString("descricao"),
							rs.getObject("os_id", UUID.class));
				})
				.list();
		});
	}

}
