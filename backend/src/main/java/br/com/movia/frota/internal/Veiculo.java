package br.com.movia.frota.internal;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import br.com.movia.auditoria.Auditavel;
import br.com.movia.auditoria.Sensivel;

/**
 * Ônibus, micro ou van da frota de uma empresa (migrações V5 e V6). Auditável: criação, alteração,
 * desativação e reativação vão para o histórico (demanda 006). Com histórico, não é apagado:
 * é desativado com motivo (ADR-010).
 */
@Entity
@Table(name = "veiculo")
@Auditavel("onibus")
class Veiculo {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(nullable = false)
	private String prefixo;

	@Column(nullable = false)
	private String placa;

	@Column(nullable = false)
	private String tipo;

	@Column(nullable = false)
	private String modelo;

	private String carroceria;

	@Column(nullable = false)
	private short ano;

	@Column(nullable = false)
	private short lugares;

	@Column(name = "km_atual")
	private Integer kmAtual;

	@Column(name = "ar_condicionado", nullable = false)
	private boolean arCondicionado;

	@Column(nullable = false)
	private boolean acessibilidade;

	@Column(nullable = false)
	private boolean ativo;

	@Column(name = "desativado_em")
	private Instant desativadoEm;

	@Column(name = "motivo_desativacao")
	private String motivoDesativacao;

	/** Do CRLV; sensível: mascarado na leitura e "valor alterado" no histórico (011c, RN-3 e RN-6). */
	@Sensivel
	private String renavam;

	@Sensivel
	private String chassi;

	@Version
	private int versao;

	protected Veiculo() {
	}

	Veiculo(UUID empresaId, String prefixo, String placa, String tipo, String modelo, String carroceria, int ano,
			int lugares, Integer kmAtual, boolean arCondicionado, boolean acessibilidade) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.prefixo = prefixo;
		this.placa = placa;
		this.tipo = tipo;
		this.modelo = modelo;
		this.carroceria = carroceria;
		this.ano = (short) ano;
		this.lugares = (short) lugares;
		this.kmAtual = kmAtual;
		this.arCondicionado = arCondicionado;
		this.acessibilidade = acessibilidade;
		this.ativo = true;
	}

	/** Troca os dados editáveis (o prefixo não muda) e devolve quantos campos mudaram. */
	int atualizar(String placa, String tipo, String modelo, String carroceria, int ano, int lugares, Integer kmAtual,
			boolean arCondicionado, boolean acessibilidade) {
		int mudancas = 0;
		mudancas += mudou(this.placa, placa);
		mudancas += mudou(this.tipo, tipo);
		mudancas += mudou(this.modelo, modelo);
		mudancas += mudou(this.carroceria, carroceria);
		mudancas += mudou(this.ano, (short) ano);
		mudancas += mudou(this.lugares, (short) lugares);
		mudancas += mudou(this.kmAtual, kmAtual);
		mudancas += mudou(this.arCondicionado, arCondicionado);
		mudancas += mudou(this.acessibilidade, acessibilidade);
		if (mudancas > 0) {
			this.placa = placa;
			this.tipo = tipo;
			this.modelo = modelo;
			this.carroceria = carroceria;
			this.ano = (short) ano;
			this.lugares = (short) lugares;
			this.kmAtual = kmAtual;
			this.arCondicionado = arCondicionado;
			this.acessibilidade = acessibilidade;
		}
		return mudancas;
	}

	/** Km informado na conclusão de uma OS (024b, RN-9, item 2): o odômetro só anda para a frente. */
	boolean avancarKm(int km) {
		if (this.kmAtual != null && km <= this.kmAtual) {
			return false;
		}
		this.kmAtual = km;
		return true;
	}

	/** RENAVAM e chassi novos (nulo mantém o atual); devolve quantos mudaram (011c, RN-8). */
	int trocarCrlv(String renavam, String chassi) {
		int mudancas = 0;
		if (renavam != null && !renavam.equals(this.renavam)) {
			this.renavam = renavam;
			mudancas++;
		}
		if (chassi != null && !chassi.equals(this.chassi)) {
			this.chassi = chassi;
			mudancas++;
		}
		return mudancas;
	}

	/** Só os 4 últimos dígitos à vista: {@code *******0090} (011c, RN-3). */
	static String mascararRenavam(String renavam) {
		return renavam == null ? null : "*".repeat(7) + renavam.substring(7);
	}

	/** Os 3 primeiros e os 6 últimos caracteres à vista: {@code 9MV********001009}. */
	static String mascararChassi(String chassi) {
		return chassi == null ? null : chassi.substring(0, 3) + "*".repeat(8) + chassi.substring(11);
	}

	void desativar(String motivo, Instant em) {
		this.ativo = false;
		this.motivoDesativacao = motivo;
		this.desativadoEm = em;
	}

	void reativar() {
		this.ativo = true;
		this.motivoDesativacao = null;
		this.desativadoEm = null;
	}

	private static int mudou(Object antes, Object depois) {
		return Objects.equals(antes, depois) ? 0 : 1;
	}

	String getRenavam() {
		return renavam;
	}

	String getChassi() {
		return chassi;
	}

	UUID getId() {
		return id;
	}

	UUID getEmpresaId() {
		return empresaId;
	}

	String getPrefixo() {
		return prefixo;
	}

	String getPlaca() {
		return placa;
	}

	String getTipo() {
		return tipo;
	}

	String getModelo() {
		return modelo;
	}

	String getCarroceria() {
		return carroceria;
	}

	int getAno() {
		return ano;
	}

	int getLugares() {
		return lugares;
	}

	Integer getKmAtual() {
		return kmAtual;
	}

	boolean isArCondicionado() {
		return arCondicionado;
	}

	boolean isAcessibilidade() {
		return acessibilidade;
	}

	boolean isAtivo() {
		return ativo;
	}

	Instant getDesativadoEm() {
		return desativadoEm;
	}

	String getMotivoDesativacao() {
		return motivoDesativacao;
	}

	int getVersao() {
		return versao;
	}

}
