package br.com.movia.escala.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.escala.TrocasNaEscala;
import br.com.movia.viagens.RecusaNaViagem;

/**
 * Escala do dia (015a e 015b): o quadro de hoje, os conflitos calculados com as sugestões, "Livres agora",
 * os candidatos para trocar, a troca e o afastamento, a prévia da mensagem, o envio e o desfazer (015c).
 * Veem: administrador, diretor, administrativo e tráfego (015a, RN-8); trocam, afastam, enviam e
 * desfazem: administrador, diretor e tráfego (015b, RN-13; 015c, RN-9). Manutenção,
 * motorista e cliente recebem 403 em tudo.
 */
@RestController
@RequestMapping("/api/escala")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class EscalaController {

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private final ServicoDaEscala servico;
	private final ServicoDeTrocas trocas;
	private final EnvioDasAlteracoes envio;
	private final Clock relogio;

	EscalaController(ServicoDaEscala servico, ServicoDeTrocas trocas, EnvioDasAlteracoes envio,
			Optional<Clock> relogio) {
		this.servico = servico;
		this.trocas = trocas;
		this.envio = envio;
		this.relogio = relogio.orElse(Clock.system(ServicoDaEscala.FUSO));
	}

	/** A escala de hoje, no horário de Brasília. */
	@GetMapping
	ServicoDaEscala.EscalaDoDia hoje() {
		var agora = relogio.instant().atZone(ServicoDaEscala.FUSO);
		return servico.montar(LocalDate.from(agora), agora.format(HORA));
	}

	/** Quem pode substituir nas viagens de hoje (RN-5): {@code campo} é {@code veiculo} ou {@code motorista}. */
	@GetMapping("/candidatos")
	List<TrocasNaEscala.Candidato> candidatos(@RequestParam String campo, @RequestParam List<UUID> viagens) {
		return trocas.candidatos(campo(campo), viagens);
	}

	/**
	 * Um pedido de troca da tela.
	 * @param conflito o tipo do conflito quando aplica a sugestão: o motivo no histórico é o rótulo dele
	 *        (RN-10); nulo na troca manual, que usa o {@code motivo} opcional
	 */
	record PedidoDeTroca(List<TrocasNaEscala.ViagemDaTroca> viagens, UUID veiculo, UUID motorista, String conflito,
			String motivo) {
	}

	record Acao(UUID acao) {
	}

	@PostMapping("/trocas")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	Acao trocar(@RequestBody PedidoDeTroca pedido) {
		String motivo = pedido.conflito() == null ? pedido.motivo() : motivoDoConflito(pedido.conflito());
		return new Acao(trocas
			.trocar(new TrocasNaEscala.Troca(pedido.viagens(), pedido.veiculo(), pedido.motorista(), motivo)));
	}

	record PedidoDeAfastamento(UUID motorista, UUID viagem) {
	}

	@PostMapping("/afastamentos")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	void afastar(@RequestBody PedidoDeAfastamento pedido) {
		trocas.afastar(pedido.motorista(), pedido.viagem());
	}

	/** A prévia da mensagem aos motoristas afetados (015c, RN-5). */
	@GetMapping("/previa")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	EnvioDasAlteracoes.Previa previa() {
		return envio.previa();
	}

	/** @param alteracoes as alterações da prévia */
	record PedidoDeEnvio(List<UUID> alteracoes) {
	}

	/** "Marcar como enviadas" (015c, RN-6): só as alterações da prévia. */
	@PostMapping("/envios")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	EnvioDasAlteracoes.Enviado marcar(@RequestBody PedidoDeEnvio pedido) {
		return envio.marcar(pedido == null ? null : pedido.alteracoes());
	}

	/** "Desfazer" uma ação ainda não enviada (015c, RN-7). */
	@PostMapping("/acoes/{acao}/desfazer")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	void desfazer(@PathVariable UUID acao) {
		envio.desfazer(acao);
	}

	private static TrocasNaEscala.Campo campo(String campo) {
		return switch (campo) {
			case "veiculo" -> TrocasNaEscala.Campo.VEICULO;
			case "motorista" -> TrocasNaEscala.Campo.MOTORISTA;
			default -> throw new RecusaNaViagem(422, "Escolha veículo ou motorista.");
		};
	}

	static String motivoDoConflito(String tipo) {
		return switch (tipo) {
			case "VEICULO_INDISPONIVEL" -> TrocasNaEscala.MOTIVO_VEICULO_INDISPONIVEL;
			case "MOTORISTA_NAO_PODE_DIRIGIR" -> TrocasNaEscala.MOTIVO_MOTORISTA_NAO_PODE_DIRIGIR;
			case "MOTORISTA_AUSENTE" -> TrocasNaEscala.MOTIVO_MOTORISTA_AUSENTE;
			case "SOBREPOSICAO" -> TrocasNaEscala.MOTIVO_SOBREPOSICAO;
			default -> throw new RecusaNaViagem(422, "Conflito desconhecido.");
		};
	}

}
