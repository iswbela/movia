package br.com.movia.viagens;

/**
 * Ação numa viagem recusada (demanda 018b), com o status HTTP e a mensagem que a tela mostra: 404
 * (não encontrada), 403 (perfil), 409 (a situação mudou, já excluída ou o aviso de medição sem a
 * ciência) e 422 (motivo). Nada é gravado. Na criação, edição e correção (018d), o 422 diz também o
 * campo do painel ({@code linha}, {@code data}, {@code passageirosPrevistos}...).
 */
public class RecusaNaViagem extends RuntimeException {

	private final int status;
	private final String campo;

	public RecusaNaViagem(int status, String mensagem) {
		this(status, null, mensagem);
	}

	public RecusaNaViagem(int status, String campo, String mensagem) {
		super(mensagem);
		this.status = status;
		this.campo = campo;
	}

	public int status() {
		return status;
	}

	/** O campo do painel com o problema, ou nulo. */
	public String campo() {
		return campo;
	}

}
