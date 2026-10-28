package br.com.movia.notificacoes.internal;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Acesso;

/**
 * Quem ligou ou desligou o resumo na empresa do contexto (020, RN-2 e RN-3), na tabela {@code resumo_escolha}
 * (RLS). Sem escolha gravada, vale o padrão do perfil. Precisa de transação com empresa.
 */
@Component
class EscolhasDoResumo {

	private final JdbcClient jdbc;

	EscolhasDoResumo(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * Ligado por padrão para quem tem o perfil Administrador ou Diretor (e o admin do sistema); desligado para os
	 * outros (RN-2; 050a, RN-10).
	 */
	static boolean padrao(Acesso acesso) {
		return acesso.administrador() || acesso.temPerfil("diretor");
	}

	Optional<Boolean> gravada(UUID usuario) {
		return jdbc.sql("select ligado from movia.resumo_escolha where usuario_id = ?")
			.param(usuario)
			.query(Boolean.class)
			.optional();
	}

	/** Todas as escolhas gravadas na empresa do contexto. */
	Map<UUID, Boolean> todas() {
		Map<UUID, Boolean> escolhas = new HashMap<>();
		jdbc.sql("select usuario_id, ligado from movia.resumo_escolha")
			.query((rs, i) -> escolhas.put(rs.getObject("usuario_id", UUID.class), rs.getBoolean("ligado")))
			.list();
		return escolhas;
	}

	void gravar(UUID usuario, boolean ligado, Instant agora) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Escolha do resumo sem empresa no contexto"));
		jdbc.sql("""
				insert into movia.resumo_escolha (empresa_id, usuario_id, ligado, alterado_em) values (?, ?, ?, ?)
				on conflict (empresa_id, usuario_id)
				do update set ligado = excluded.ligado, alterado_em = excluded.alterado_em""")
			.params(empresa, usuario, ligado, OffsetDateTime.ofInstant(agora, ZoneOffset.UTC))
			.update();
	}

}
