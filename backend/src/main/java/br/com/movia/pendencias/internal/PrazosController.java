package br.com.movia.pendencias.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.documentos.PrazosDosAlertas;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.pendencias.internal.ServicoDePendencias.Pendencia;

/**
 * A conferência de prazos na tela (017b): a situação de hoje para o aviso de Alertas (RN-15 e RN-16), o
 * "Conferir agora" do administrador e do diretor (RN-17) e a situação agora da fonte de uma pendência de
 * prazo, para o painel (RN-13). Os 5 perfis da gestão leem; motorista e cliente recebem 403.
 */
@RestController
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO', 'MANUTENCAO')")
class PrazosController {

	static final String EM_DIA_AGORA = "Em dia agora. Este prazo será encerrado na próxima conferência.";

	/**
	 * A situação de hoje (RN-15).
	 * @param situacao {@code em_dia}, {@code falhou}, {@code atrasada} ou {@code aguardando}
	 * @param concluidaHoje o início da conferência concluída de hoje ("Prazos conferidos hoje às 04:30.")
	 * @param ultimaConcluida "Última conferência concluída: 05/10/2026, 04:30."; nulo sem nenhuma
	 * @param podeConferir "Conferir agora" para o administrador e o diretor (RN-17)
	 */
	record SituacaoNaTela(String situacao, Instant concluidaHoje, Instant ultimaConcluida, boolean podeConferir) {
	}

	/** O fim do "Conferir agora": os números e a mensagem (RN-17). */
	record Conferida(int abertas, int encerradas, int mantidas, String mensagem) {
	}

	/**
	 * A situação agora da fonte (RN-13).
	 * @param naJanela a fonte ainda está numa linha de Alertas
	 * @param severidade {@code vencido}, {@code critico} ou {@code atencao}; nula fora da janela
	 * @param prazo "vence em 9 dias", "vencida há 1.200 km"; fora da janela, o aviso de "Em dia agora"
	 * @param data a data embaixo do prazo; nula quando há complemento ou fora da janela
	 * @param complemento "por km"
	 * @param detalhe o que é próprio da categoria (na preventiva, o item do plano com a OS aberta)
	 */
	record SituacaoDaFonte(boolean naJanela, String severidade, String prazo, LocalDate data, String complemento,
			Object detalhe) {
	}

	private final ConferenciaDePrazos conferencia;
	private final ServicoDePendencias pendencias;
	private final PrazosDosAlertas prazos;

	PrazosController(ConferenciaDePrazos conferencia, ServicoDePendencias pendencias, PrazosDosAlertas prazos) {
		this.conferencia = conferencia;
		this.pendencias = pendencias;
		this.prazos = prazos;
	}

	@GetMapping("/api/prazos/conferencia")
	SituacaoNaTela situacao() {
		ConferenciaDePrazos.Situacao s = conferencia.situacao();
		return new SituacaoNaTela(s.situacao(), s.concluidaHoje(), s.ultimaConcluida(), podeConferir(sessao()));
	}

	@PostMapping("/api/prazos/conferencia")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR')")
	Conferida conferir() {
		ConferenciaDePrazos.Resultado r = conferencia.pedir(sessao());
		if (!r.concluida()) {
			throw ProblemaDasPendencias.conferenciaFalhou();
		}
		return new Conferida(r.abertas(), r.encerradas(), r.mantidas(), mensagem(r));
	}

	/** 404 para o problema, para a pendência de outra empresa e, na manutenção, para a de motorista. */
	@GetMapping("/api/pendencias/{id}/situacao")
	SituacaoDaFonte situacaoDaFonte(@PathVariable UUID id) {
		Pendencia p = pendencias.buscar(id);
		if (!p.deTipoPrazo() || p.fonte() == null) {
			throw ProblemaDasPendencias.naoEncontrada();
		}
		Optional<PrazosDosAlertas.Prazo> agora = prazos.prazo(p.fonte().categoria(), p.fonte().id(), prazos.hoje());
		return agora
			.map(a -> new SituacaoDaFonte(true, severidade(a), a.prazo(), a.data(), a.complemento(), a.detalhe()))
			.orElseGet(() -> new SituacaoDaFonte(false, null, EM_DIA_AGORA, null, null, null));
	}

	/** "Prazos conferidos: 2 abertos, 1 encerrado." ou "Prazos conferidos. Nada mudou." (RN-17). */
	static String mensagem(ConferenciaDePrazos.Resultado r) {
		if (r.abertas() == 0 && r.encerradas() == 0) {
			return "Prazos conferidos. Nada mudou.";
		}
		return "Prazos conferidos: " + r.abertas() + (r.abertas() == 1 ? " aberto, " : " abertos, ") + r.encerradas()
				+ (r.encerradas() == 1 ? " encerrado." : " encerrados.");
	}

	private static String severidade(PrazosDosAlertas.Prazo p) {
		return switch (p.grupo()) {
			case VENCIDO -> "vencido";
			case CRITICO -> "critico";
			default -> "atencao";
		};
	}

	static boolean podeConferir(UsuarioLogado quem) {
		return quem.perfil() == Perfil.ADMINISTRADOR || quem.perfil() == Perfil.DIRETOR;
	}

	private static UsuarioLogado sessao() {
		return UsuarioLogado.atual().orElseThrow(() -> new IllegalStateException("Conferência de prazos sem sessão"));
	}

}
