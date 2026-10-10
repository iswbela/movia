package br.com.movia.contas.internal;

import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.contas.ContasAReceber;
import br.com.movia.empresas.EmpresaContexto;

/**
 * A conta a receber lançada pela medição faturada (demanda 026c, RN-6), na transação de quem chama e na
 * empresa do contexto (o RLS recusa outra). A criação vai para a auditoria (ADR-019) na mesma transação.
 */
@Service
class LancamentoDeContas implements ContasAReceber {

	/** Entidade na auditoria. */
	static final String ENTIDADE = "conta_receber";

	private final JdbcClient jdbc;
	private final RegistroDeHistorico registro;

	LancamentoDeContas(JdbcClient jdbc, RegistroDeHistorico registro) {
		this.jdbc = jdbc;
		this.registro = registro;
	}

	@Override
	public boolean existe(String numero) {
		return jdbc.sql("select exists (select 1 from movia.conta_receber where numero = ?)")
			.param(numero)
			.query(Boolean.class)
			.single();
	}

	@Override
	public UUID lancarDaMedicao(ContaDaMedicao conta) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Conta a receber sem empresa no contexto"));
		UUID id = UUID.randomUUID();
		jdbc.sql("""
				insert into movia.conta_receber (id, empresa_id, numero, cliente_id, descricao, valor, vencimento,
				    medicao_id)
				values (?, ?, ?, ?, ?, ?, ?, ?)""")
			.param(id)
			.param(empresa)
			.param(conta.numero())
			.param(conta.clienteId())
			.param(conta.descricao())
			.param(conta.valor())
			.param(conta.vencimento())
			.param(conta.medicaoId())
			.update();
		registro.registrar(ENTIDADE, id, Operacao.CRIACAO,
				List.of(new Alteracao("numero", null, conta.numero(), false),
						new Alteracao("descricao", null, conta.descricao(), false),
						new Alteracao("valor", null, conta.valor().setScale(2, RoundingMode.HALF_UP).toPlainString(), false),
						new Alteracao("vencimento", null, conta.vencimento().toString(), false)),
				Map.of("medicao", conta.medicaoId().toString()));
		return id;
	}

	@Override
	public Optional<String> numeroDaMedicao(UUID medicaoId) {
		return jdbc.sql("select numero from movia.conta_receber where medicao_id = ?")
			.param(medicaoId)
			.query(String.class)
			.optional();
	}

}
