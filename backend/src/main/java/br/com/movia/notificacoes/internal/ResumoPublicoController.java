package br.com.movia.notificacoes.internal;

import java.net.URI;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.inicio.FotografiaDoInicio.ItemDaFotografia;
import br.com.movia.inicio.FotografiaDoInicio.LinhaDaFotografia;

/**
 * O link público do resumo (020, RN-9 e RN-10): {@code GET /api/publico/resumos/{codigo}}, sem login. A empresa
 * vem só do código conferido, nunca da requisição nem da sessão, e a leitura roda no contexto dela (RLS). Código
 * mal formado, adulterado, assinado com outro segredo ou de fotografia inexistente: 404 "Link inválido.", igual
 * para todos; depois do fim do dia: 410. Toda resposta leva {@code no-store}, {@code noindex} e
 * {@code no-referrer}. Cada abertura vai para o log com o id da fotografia, sem o código.
 */
@RestController
class ResumoPublicoController {

	static final String INVALIDO = "Link inválido.";
	static final String EXPIRADO = "Este link expirou. Os resumos valem só até o fim do dia.";

	private static final Logger log = LoggerFactory.getLogger(ResumoPublicoController.class);

	/**
	 * Sem o nome de quem recebeu (RN-10).
	 * @param diaPorExtenso "terça, 06/10/2026"
	 * @param geradoAs "05:00"
	 */
	record ResumoPublico(String empresa, LocalDate dia, String diaPorExtenso, String geradoAs,
			List<ItemDaFotografia> precisaDeVoce, List<LinhaDaFotografia> hoje) {
	}

	private final CodigoDoLink codigos;
	private final FotografiasDoResumo fotografias;
	private final TransactionTemplate transacao;
	private final Clock relogio;

	ResumoPublicoController(CodigoDoLink codigos, FotografiasDoResumo fotografias, TransactionTemplate transacao,
			Optional<Clock> relogio) {
		this.codigos = codigos;
		this.fotografias = fotografias;
		this.transacao = transacao;
		this.relogio = relogio.orElse(Clock.system(ResumoDiario.FUSO));
	}

	@GetMapping("/api/publico/resumos/{codigo}")
	ResponseEntity<?> abrir(@PathVariable String codigo) {
		Optional<CodigoDoLink.Conferido> conferido = codigos.conferir(codigo);
		if (conferido.isEmpty()) {
			return problema(HttpStatus.NOT_FOUND, INVALIDO);
		}
		CodigoDoLink.Conferido c = conferido.get();
		if (!Instant.now(relogio).isBefore(c.expiraEm())) {
			log.info("Resumo diário: link expirado aberto (fotografia {}).", c.fotografia());
			return problema(HttpStatus.GONE, EXPIRADO);
		}
		Optional<FotografiasDoResumo.Gravada> lida = EmpresaContexto.executarComo(c.empresa(),
				() -> transacao.execute(s -> fotografias.porId(c.fotografia())));
		if (lida == null || lida.isEmpty() || !lida.get().empresa().equals(c.empresa())) {
			return problema(HttpStatus.NOT_FOUND, INVALIDO);
		}
		FotografiasDoResumo.Gravada f = lida.get();
		log.info("Resumo diário aberto pelo link (fotografia {}).", f.id());
		MensagemDoResumo.Cabecalho cabecalho = ResumoDiario.cabecalho(f);
		return ResponseEntity.ok()
			.headers(PROTEGIDO)
			.body(new ResumoPublico(f.conteudo().empresa(), f.dia(), cabecalho.diaPorExtenso(), cabecalho.hora(),
					f.conteudo().precisaDeVoce(), f.conteudo().hoje()));
	}

	private static final HttpHeaders PROTEGIDO = protegido();

	private static HttpHeaders protegido() {
		HttpHeaders h = new HttpHeaders();
		h.setCacheControl("no-store");
		h.set("X-Robots-Tag", "noindex");
		h.set("Referrer-Policy", "no-referrer");
		return HttpHeaders.readOnlyHttpHeaders(h);
	}

	/** Sem o código no {@code instance} (o padrão seria o endereço pedido). */
	private static ResponseEntity<ProblemDetail> problema(HttpStatus status, String mensagem) {
		ProblemDetail p = ProblemDetail.forStatusAndDetail(status, mensagem);
		p.setInstance(URI.create("/api/publico/resumos"));
		return ResponseEntity.status(status).headers(PROTEGIDO).body(p);
	}

}
