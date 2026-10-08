package br.com.movia.auditoria.internal;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.ExecutorPorEmpresa;
import br.com.movia.empresas.UsuarioLogado;
import tools.jackson.databind.json.JsonMapper;

/**
 * Insere uma linha em {@code movia.historico}, na conexão e na transação de quem chama (RN-5).
 * O autor vem da sessão ou do executor de jobs, nunca da requisição (RN-7).
 */
@Component
class GravadorDeHistorico {

	/** @param adminDoSistema indicação "admin do sistema" (demanda 007, RN-11 e RN-12) */
	record Autor(String tipo, UUID id, String nome, String tarefa, boolean adminDoSistema) {

		static Autor usuario(UUID id, String nome, boolean adminDoSistema) {
			return new Autor("usuario", id, nome, null, adminDoSistema);
		}

		static Autor sistema(String tarefa) {
			return new Autor("sistema", null, "Sistema", tarefa, false);
		}

	}

	record Registro(UUID empresaId, Instant ocorridoEm, Autor autor, String entidade, UUID registroId,
			Operacao operacao, List<Alteracao> alteracoes, Map<String, String> detalhe, String motivo) {
	}

	private final JdbcClient jdbc;
	private final JsonMapper json;

	GravadorDeHistorico(JdbcClient jdbc, JsonMapper json) {
		this.jdbc = jdbc;
		this.json = json;
	}

	static Autor autorAtual() {
		return UsuarioLogado.atual()
			.map(u -> Autor.usuario(u.usuarioId(), u.nome(), u.adminDoSistema()))
			.orElseGet(() -> Autor.sistema(ExecutorPorEmpresa.tarefaAtual().orElse(null)));
	}

	void gravar(Registro r) {
		Map<String, String> detalhe = new LinkedHashMap<>(r.detalhe() == null ? Map.of() : r.detalhe());
		if (r.autor().tarefa() != null) {
			detalhe.put("tarefa", r.autor().tarefa());
		}
		jdbc.sql("""
				insert into movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_id, autor_nome,
				                             autor_admin_sistema, entidade, registro_id, operacao, alteracoes,
				                             detalhe, motivo)
				values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?)""")
			.param(UUID.randomUUID())
			.param(r.empresaId())
			.param(OffsetDateTime.ofInstant(r.ocorridoEm(), ZoneOffset.UTC))
			.param(r.autor().tipo())
			.param(r.autor().id())
			.param(r.autor().nome())
			.param(r.autor().adminDoSistema())
			.param(r.entidade())
			.param(r.registroId())
			.param(r.operacao().codigo())
			.param(json.writeValueAsString(r.alteracoes()))
			.param(detalhe.isEmpty() ? null : json.writeValueAsString(detalhe))
			.param(r.motivo())
			.update();
	}

}
