package br.com.movia.pendencias.internal;

import java.util.Arrays;
import java.util.Optional;

/**
 * "O que aconteceu?" (016b, RN-3), na ordem do passo 1, com o alvo que cada uma aceita (RN-4) e quem
 * cuida por padrão (RN-6). Os textos ficam aqui para a Escala, a ficha e o Início dizerem igual.
 */
enum Categoria {

	PNEU_FURADO("pneu_furado", "Pneu furado", "pneu furado", Alvo.VEICULO, "com pneu furado", null),
	QUEBROU("quebrou", "Quebrou / não liga", "quebrou / não liga", Alvo.VEICULO, "quebrado ou sem ligar", null),
	AR_CONDICIONADO("ar_condicionado", "Ar-condicionado", "ar-condicionado", Alvo.VEICULO,
			"com problema no ar-condicionado", null),
	MOTORISTA_FALTOU("motorista_faltou", "Motorista faltou", "motorista faltou", Alvo.MOTORISTA, null, "faltou"),
	ACIDENTE("acidente", "Acidente", "acidente", Alvo.AMBOS, "envolvido em acidente", "envolvido em acidente"),
	ABASTECER("abastecer", "Precisa abastecer", "precisa abastecer", Alvo.VEICULO, "precisando abastecer", null),
	OUTRO("outro", "Outro", "outro", Alvo.AMBOS, "com um problema", "com um problema");

	enum Alvo {
		VEICULO, MOTORISTA, AMBOS;

		boolean aceitaVeiculo() {
			return this != MOTORISTA;
		}

		boolean aceitaMotorista() {
			return this != VEICULO;
		}
	}

	final String codigo;
	final String nome;
	/** O nome no meio da frase: "Problema · pneu furado", "não roda (pneu furado, …)". */
	final String minusculo;
	final Alvo alvo;
	/** "Micro 1014 com pneu furado, não roda." (RN-14); nulo se não aceita ônibus. */
	final String fraseDoVeiculo;
	/** "Thiago Santos faltou." (RN-14); nulo se não aceita motorista. */
	final String fraseDoMotorista;

	Categoria(String codigo, String nome, String minusculo, Alvo alvo, String fraseDoVeiculo,
			String fraseDoMotorista) {
		this.codigo = codigo;
		this.nome = nome;
		this.minusculo = minusculo;
		this.alvo = alvo;
		this.fraseDoVeiculo = fraseDoVeiculo;
		this.fraseDoMotorista = fraseDoMotorista;
	}

	static Optional<Categoria> doCodigo(String codigo) {
		return Arrays.stream(values()).filter(c -> c.codigo.equals(codigo)).findFirst();
	}

	/** Quem cuida por padrão (RN-6, [HIPÓTESE]). */
	Papel responsavelPadrao(boolean motorista) {
		return switch (this) {
			case PNEU_FURADO, QUEBROU, AR_CONDICIONADO -> Papel.MANUTENCAO;
			case MOTORISTA_FALTOU, ABASTECER -> Papel.TRAFEGO;
			case ACIDENTE -> motorista ? Papel.TRAFEGO : Papel.MANUTENCAO;
			case OUTRO -> null;
		};
	}

	/** O motivo curto do motorista que não dirige: "Não vai dirigir (faltou)" (RN-12). */
	String motivoDoMotorista() {
		return switch (this) {
			case MOTORISTA_FALTOU -> "faltou";
			case OUTRO -> "outro problema";
			default -> minusculo;
		};
	}

	/** O motivo curto do veículo que não roda: "não roda (pneu furado, …)" (RN-11). */
	String motivoDoVeiculo() {
		return this == OUTRO ? "outro problema" : minusculo;
	}

}
