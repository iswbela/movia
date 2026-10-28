package br.com.movia.notificacoes.internal;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.Pode;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.UsuarioLogado;

/**
 * O interruptor "Resumo diário por e-mail" do menu do usuário (020, RN-3 e RN-14): só lê e grava a escolha da
 * própria sessão, na empresa da sessão. Qualquer id no corpo é ignorado. Mudar grava no histórico da empresa
 * (RN-13). O admin do sistema não tem vínculo e não recebe o resumo (RN-1): para ele, o interruptor não aparece.
 * Só a gestão chega aqui (configuração de segurança).
 */
@RestController
@PreAuthorize(Pode.RECEBER_RESUMO_DIARIO)
class EscolhaDoResumoController {

	static final String ENTIDADE = "resumo_diario";
	static final String CAMPO = "Resumo diário por e-mail";

	/** @param disponivel {@code false} para o admin do sistema, que não recebe o resumo */
	record Escolha(boolean ligado, boolean disponivel) {
	}

	/** Só o {@code ligado}: outros campos do corpo (um id, por exemplo) são ignorados. */
	record Pedido(Boolean ligado) {
	}

	private final EscolhasDoResumo escolhas;
	private final RegistroDeHistorico historico;
	private final TransactionTemplate transacao;
	private final Clock relogio;

	EscolhaDoResumoController(EscolhasDoResumo escolhas, RegistroDeHistorico historico, TransactionTemplate transacao,
			Optional<Clock> relogio) {
		this.escolhas = escolhas;
		this.historico = historico;
		this.transacao = transacao;
		this.relogio = relogio.orElse(Clock.system(ResumoDiario.FUSO));
	}

	@GetMapping("/api/resumo-diario/escolha")
	Escolha ler() {
		UsuarioLogado u = UsuarioLogado.atual().orElseThrow();
		if (u.adminDoSistema()) {
			return new Escolha(false, false);
		}
		return new Escolha(transacao.execute(s -> ligado(u)), true);
	}

	@PutMapping("/api/resumo-diario/escolha")
	ResponseEntity<?> gravar(@RequestBody(required = false) Pedido pedido) {
		UsuarioLogado u = UsuarioLogado.atual().orElseThrow();
		if (u.adminDoSistema()) {
			return problema(HttpStatus.FORBIDDEN, "O resumo diário é só para quem tem acesso à empresa.");
		}
		if (pedido == null || pedido.ligado() == null) {
			return problema(HttpStatus.UNPROCESSABLE_CONTENT, "Diga se o resumo fica ligado ou desligado.");
		}
		boolean depois = pedido.ligado();
		transacao.executeWithoutResult(s -> {
			boolean antes = ligado(u);
			if (antes == depois) {
				return;
			}
			escolhas.gravar(u.usuarioId(), depois, Instant.now(relogio));
			historico.registrar(ENTIDADE, u.usuarioId(), Operacao.ALTERACAO,
					List.of(new Alteracao(CAMPO, texto(antes), texto(depois), false)), Map.of());
		});
		return ResponseEntity.ok(new Escolha(depois, true));
	}

	private boolean ligado(UsuarioLogado u) {
		return escolhas.gravada(u.usuarioId()).orElseGet(() -> EscolhasDoResumo.padrao(u.acesso()));
	}

	private static String texto(boolean ligado) {
		return ligado ? "ligado" : "desligado";
	}

	private static ResponseEntity<ProblemDetail> problema(HttpStatus status, String mensagem) {
		return ResponseEntity.status(status).body(ProblemDetail.forStatusAndDetail(status, mensagem));
	}

}
