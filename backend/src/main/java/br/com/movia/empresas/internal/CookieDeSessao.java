package br.com.movia.empresas.internal;

import org.springframework.session.web.http.DefaultCookieSerializer;

/**
 * Cookie da sessão: HttpOnly, SameSite=Lax e, sem "Lembrar de mim", sem validade (some ao fechar o
 * navegador). Com "Lembrar de mim", fica persistente pelo prazo configurado.
 */
class CookieDeSessao extends DefaultCookieSerializer {

	static final String NOME = "MOVIA_SESSAO";

	/** Atributo da requisição que pede o cookie persistente ao gravar o identificador da sessão. */
	static final String LEMBRAR = CookieDeSessao.class.getName() + ".LEMBRAR";

	private final int validadeLembrar;

	CookieDeSessao(ConfiguracaoDeSessao config) {
		this.validadeLembrar = (int) config.lembrar().toSeconds();
		setCookieName(NOME);
		setUseHttpOnlyCookie(true);
		setSameSite("Lax");
		setUseSecureCookie(config.cookieSeguro());
		setCookiePath("/");
	}

	@Override
	public void writeCookieValue(CookieValue cookieValue) {
		boolean apagando = cookieValue.getCookieValue() == null || cookieValue.getCookieValue().isEmpty();
		if (!apagando && cookieValue.getRequest().getAttribute(LEMBRAR) != null) {
			cookieValue.setCookieMaxAge(validadeLembrar);
		}
		super.writeCookieValue(cookieValue);
	}

}
