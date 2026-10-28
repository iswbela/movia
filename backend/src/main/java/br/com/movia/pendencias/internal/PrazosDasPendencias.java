package br.com.movia.pendencias.internal;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.documentos.AcompanhamentoDosPrazos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.PrazosDosAlertas;
import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;

/**
 * As pendências de prazo gravadas (017b): as abertas de cada fonte, abrir e encerrar, na transação de quem
 * chama (a conferência) e na empresa do contexto (o RLS isola). A pendência é gravada com SQL, então o
 * histórico sai pelo {@link RegistroDeHistorico} na mesma transação (ADR-019): falhou um, nada é gravado.
 * O chip de Alertas ({@link AcompanhamentoDosPrazos}) também sai daqui.
 */
@Component
class PrazosDasPendencias implements AcompanhamentoDosPrazos {

	/**
	 * Uma pendência de prazo aberta, com o que a conferência precisa para encerrá-la.
	 * @param alvoRotulo "ônibus 1011", "micro 1015" ou "Rogério Campos"
	 */
	record Aberta(UUID id, String categoria, UUID fonte, String status, boolean motorista, String alvoRotulo,
			boolean alvoAtivo) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final RegistroDeHistorico registro;

	PrazosDasPendencias(JdbcClient jdbc, TransactionTemplate transacao, RegistroDeHistorico registro) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.registro = registro;
	}

	/** As pendências de prazo abertas ou em andamento da empresa do contexto. */
	List<Aberta> abertas() {
		return jdbc.sql("""
				select p.id, p.categoria, coalesce(p.documento_id, p.plano_preventivo_id) as fonte, p.status,
				       p.motorista_id is not null as motorista, ve.prefixo, ve.tipo, ve.ativo as veiculo_ativo,
				       mo.nome as motorista_nome, mo.ativo as motorista_ativo
				  from movia.pendencia p
				  left join movia.veiculo ve on ve.id = p.veiculo_id
				  left join movia.motorista mo on mo.id = p.motorista_id
				 where p.tipo = 'prazo' and p.status in ('aberta', 'em_andamento')
				 order by p.avisada_em, p.id""")
			.query((rs, i) -> {
				boolean motorista = rs.getBoolean("motorista");
				return new Aberta(rs.getObject("id", UUID.class), rs.getString("categoria"),
						rs.getObject("fonte", UUID.class), rs.getString("status"), motorista,
						motorista ? rs.getString("motorista_nome")
								: ServicoDePendencias.nomeDoTipo(rs.getString("tipo")) + " " + rs.getString("prefixo"),
						rs.getBoolean(motorista ? "motorista_ativo" : "veiculo_ativo"));
			})
			.list();
	}

	/**
	 * Abre a pendência de prazo da linha de Alertas (RN-10): sem pessoa, sem prazo, "impede rodar" não, com o
	 * papel padrão e "avisada por" vazia (o sistema). O histórico diz "Prazo aberto pelo sistema" (RN-19).
	 */
	UUID abrir(PrazosDosAlertas.Prazo prazo, Papel papel, Instant agora) {
		UUID id = UUID.randomUUID();
		boolean motorista = prazo.donoTipo() == DonoTipo.MOTORISTA;
		boolean documento = PrazosDosAlertas.DOCUMENTO.equals(prazo.categoria());
		jdbc.sql("""
				insert into movia.pendencia (id, empresa_id, tipo, origem, categoria, veiculo_id, motorista_id,
				    impede_rodar, responsavel_papel, status, avisada_em, versao, documento_id, plano_preventivo_id)
				values (?, movia.empresa_atual(), 'prazo', 'regra', ?, ?, ?, false, ?, 'aberta', ?, 0, ?, ?)""")
			.param(id)
			.param(prazo.categoria())
			.param(motorista ? null : prazo.donoId())
			.param(motorista ? prazo.donoId() : null)
			.param(papel.codigo)
			.param(OffsetDateTime.ofInstant(agora, ServicoDePendencias.FUSO))
			.param(documento ? prazo.fonte() : null)
			.param(documento ? null : prazo.fonte())
			.update();
		registro.registrar(ServicoDePendencias.ENTIDADE, id, Operacao.CRIACAO,
				List.of(alteracao("categoria", null, prazo.categoria()), alteracao("prazoAberto", null, prazo.resumo()),
						alteracao("responsavel", null, Papel.rotulo(papel.codigo, null)),
						alteracao("status", null, "aberta")),
				Map.of("categoria", prazo.categoria(), "tipo", "prazo"));
		return id;
	}

	/**
	 * Encerra a pendência cuja fonte saiu da janela (RN-9), com o texto e o instante, e o histórico
	 * "Status: Aberta → Resolvida" e "Encerramento: …" (RN-19). Quem encerra é o sistema.
	 */
	void encerrar(Aberta aberta, String status, String texto, Instant agora) {
		jdbc.sql("""
				update movia.pendencia
				   set status = ?, encerrada_por = null, encerrada_por_nome = ?, encerrada_em = ?, encerramento = ?,
				       versao = versao + 1
				 where id = ?""")
			.param(status)
			.param(ServicoDePendencias.SISTEMA)
			.param(OffsetDateTime.ofInstant(agora, ServicoDePendencias.FUSO))
			.param(texto)
			.param(aberta.id())
			.update();
		registro.registrar(ServicoDePendencias.ENTIDADE, aberta.id(), Operacao.ALTERACAO,
				List.of(alteracao("status", aberta.status(), status), alteracao("encerramento", null, texto)),
				Map.of("categoria", aberta.categoria(), "tipo", "prazo", "acao", "encerrada_pela_conferencia"));
	}

	/**
	 * RN-12: o chip de cada fonte com pendência de prazo aberta: "aberta · Escritório" ou "em andamento ·
	 * Patrícia Moura". A manutenção não recebe as de motorista (016b, RN-15).
	 */
	@Override
	public Map<UUID, Acompanhamento> abertos(Acesso acesso) {
		return transacao.execute(s -> {
			Map<UUID, Acompanhamento> chips = new LinkedHashMap<>();
			jdbc.sql("""
					select p.id, coalesce(p.documento_id, p.plano_preventivo_id) as fonte, p.status,
					       p.responsavel_papel, p.responsavel_nome
					  from movia.pendencia p
					 where p.tipo = 'prazo' and p.status in ('aberta', 'em_andamento')"""
					+ (acesso.pode(Permissao.ACESSAR_OPERADORES) ? "" : " and p.motorista_id is null"))
				.query((rs, i) -> {
					String status = rs.getString("status");
					String pessoa = rs.getString("responsavel_nome");
					String rotulo = "em_andamento".equals(status) && pessoa != null ? "em andamento · " + pessoa
							: ("em_andamento".equals(status) ? "em andamento · " : "aberta · ")
									+ Papel.rotulo(rs.getString("responsavel_papel"), null);
					return Map.entry(rs.getObject("fonte", UUID.class),
							new Acompanhamento(rs.getObject("id", UUID.class), status, rotulo));
				})
				.list()
				.forEach(e -> chips.put(e.getKey(), e.getValue()));
			return chips;
		});
	}

	private static Alteracao alteracao(String campo, String antes, String depois) {
		return new Alteracao(campo, antes, depois, false);
	}

}
