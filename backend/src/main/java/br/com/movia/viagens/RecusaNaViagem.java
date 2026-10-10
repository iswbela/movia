package br.com.movia.viagens;

/**
 * Ação numa viagem recusada (demanda 018b), com o status HTTP e a mensagem que a tela mostra: 404
 * (não encontrada), 403 (perfil), 409 (a situação mudou, já excluída ou o aviso de medição sem a
 * ciência) e 422 (motivo). Nada é gravado.
 */
public class RecusaNaViagem extends RuntimeException {

	private final int status;

	public RecusaNaViagem(int status, String mensagem) {
		super(mensagem);
		this.status = status;
	}

	public int status() {
		return status;
	}

}
