package br.com.movia.auditados;

import java.math.BigDecimal;
import java.util.UUID;

import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.auditoria.Auditoria;

/**
 * Rota só de teste: alteração que exige motivo, no padrão que as demandas de entidade vão usar.
 * O campo {@code autor} do corpo existe para provar que é ignorado (CA-8).
 */
@RestController
class AmostraAuditavelController {

	record Alteracao(String nome, BigDecimal valor, String motivo, String autor) {
	}

	private final AmostrasAuditaveis amostras;
	private final Auditoria auditoria;
	private final TransactionTemplate transacao;

	AmostraAuditavelController(AmostrasAuditaveis amostras, Auditoria auditoria, TransactionTemplate transacao) {
		this.amostras = amostras;
		this.auditoria = auditoria;
		this.transacao = transacao;
	}

	@PutMapping("/api/teste/amostras-auditaveis/{id}")
	void alterar(@PathVariable UUID id, @RequestBody Alteracao pedido) {
		String motivo = Auditoria.exigirMotivo(pedido.motivo());
		transacao.executeWithoutResult(s -> auditoria.comMotivo(motivo, () -> {
			AmostraAuditavel amostra = amostras.findById(id).orElseThrow();
			amostra.setNome(pedido.nome());
			amostra.setValor(pedido.valor());
		}));
	}

}
