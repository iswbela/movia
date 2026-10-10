package br.com.movia.medicoes.internal;

import java.time.YearMonth;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.viagens.MedicoesDasViagens;

/**
 * O aviso de medição já enviada das ações nas viagens (demanda 018b, RN-15), sem ciclo: a interface é do
 * módulo {@code viagens}. Roda na transação de quem chama, com a empresa do contexto (RLS).
 */
@Component
class MedicoesParaAsViagens implements MedicoesDasViagens {

	private final JdbcClient jdbc;

	MedicoesParaAsViagens(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	@Override
	public boolean jaSaiuParaOCliente(UUID contratoId, YearMonth competencia) {
		return jdbc.sql("""
				select exists (select 1 from movia.medicao
				                where contrato_id = ? and competencia = ?
				                  and status in ('enviada_ao_cliente', 'aprovada', 'faturada', 'contestada'))""")
			.param(contratoId)
			.param(competencia.atDay(1))
			.query(Boolean.class)
			.single();
	}

}
