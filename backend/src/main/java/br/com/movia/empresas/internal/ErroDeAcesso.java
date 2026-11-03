package br.com.movia.empresas.internal;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;

import org.springframework.http.HttpStatus;

/** Recusa da autenticação ou da escolha de empresa, convertida em {@code ProblemDetail}. */
class ErroDeAcesso extends RuntimeException {

	private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private final HttpStatus status;
	private final String titulo;
	private final String detalhe;
	private final Long tentarDepoisDe;

	ErroDeAcesso(HttpStatus status, String titulo, String detalhe) {
		this(status, titulo, detalhe, null);
	}

	private ErroDeAcesso(HttpStatus status, String titulo, String detalhe, Long tentarDepoisDe) {
		super(titulo);
		this.status = status;
		this.titulo = titulo;
		this.detalhe = detalhe;
		this.tentarDepoisDe = tentarDepoisDe;
	}

	static ErroDeAcesso credenciaisInvalidas() {
		return new ErroDeAcesso(HttpStatus.UNAUTHORIZED, "E-mail ou senha incorretos.",
				"Verifique seus dados e tente novamente.");
	}

	static ErroDeAcesso semEmpresa() {
		return new ErroDeAcesso(HttpStatus.FORBIDDEN, "Sua conta não tem acesso a nenhuma empresa.",
				"Fale com o suporte Movia.");
	}

	/**
	 * Entrada bloqueada por tentativas (RN-7 da 021, com o texto da RN-9 da 021-b): a hora vem no horário de Brasília,
	 * arredondada para o minuto seguinte quando o fim cai no meio de um minuto, e o Retry-After
	 * traz os segundos que faltam, arredondados para cima.
	 */
	static ErroDeAcesso bloqueado(Instant fim, Instant agora) {
		ZonedDateTime fimLocal = fim.atZone(BRASILIA);
		ZonedDateTime minuto = fimLocal.truncatedTo(ChronoUnit.MINUTES);
		if (minuto.isBefore(fimLocal)) {
			minuto = minuto.plusMinutes(1);
		}
		long milissegundos = Duration.between(agora, fim).toMillis();
		long segundos = Math.max(1, (milissegundos + 999) / 1000);
		return new ErroDeAcesso(HttpStatus.TOO_MANY_REQUESTS, "Muitas tentativas de entrada.",
				"Tente novamente às " + HORA.format(minuto)
						+ " (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.",
				segundos);
	}

	/** Nova senha recusada pelas regras do primeiro acesso (RN-3 da 009), com a mesma mensagem da tela. */
	static ErroDeAcesso senhaRecusada(String mensagem) {
		return new ErroDeAcesso(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, null);
	}

	/** A sessão deixou de valer: 401 como na RN-15 da 002, que leva ao login. */
	static ErroDeAcesso sessaoTerminou() {
		return new ErroDeAcesso(HttpStatus.UNAUTHORIZED, "Sua sessão terminou.", "Entre novamente.");
	}

	static ErroDeAcesso empresaSemVinculo() {
		return new ErroDeAcesso(HttpStatus.FORBIDDEN, "Você não tem acesso a esta empresa.", null);
	}

	/** O código do aplicativo não confere, ou já foi usado (SCRUM-7). */
	static ErroDeAcesso codigoIncorreto() {
		return new ErroDeAcesso(HttpStatus.UNPROCESSABLE_CONTENT, "Código incorreto.",
				"Confira o código de 6 dígitos no aplicativo e tente de novo.");
	}

	static ErroDeAcesso doisFatoresJaAtivos() {
		return new ErroDeAcesso(HttpStatus.CONFLICT, "A verificação em duas etapas já está ativa nesta conta.", null);
	}

	/** Confirmação sem o cadastro começado nesta sessão (SCRUM-7). */
	static ErroDeAcesso doisFatoresSemCadastro() {
		return new ErroDeAcesso(HttpStatus.CONFLICT, "O cadastro da verificação não foi começado.",
				"Comece o cadastro de novo.");
	}

	HttpStatus status() {
		return status;
	}

	String titulo() {
		return titulo;
	}

	String detalhe() {
		return detalhe;
	}

	/** Segundos para o cabeçalho Retry-After, ou nulo quando a recusa não tem prazo. */
	Long tentarDepoisDe() {
		return tentarDepoisDe;
	}

}
