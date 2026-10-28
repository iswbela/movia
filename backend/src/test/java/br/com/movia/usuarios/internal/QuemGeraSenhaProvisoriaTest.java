package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.teste.AcessosDeTeste;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.usuarios.internal.QuemGeraSenhaProvisoria.Resposta;

/** Quem gera a nova senha provisória (009, RN-7 e RN-8; opção (a) da P-6 da 008). */
class QuemGeraSenhaProvisoriaTest {

	static final UsuarioLogado.EmpresaDaSessao LESSA = new UsuarioLogado.EmpresaDaSessao(UUID.randomUUID(), "IML",
			"Irmãos Lessa");

	final UsuarioLogado marcela = new UsuarioLogado(UUID.randomUUID(), "Marcela Bastos", LESSA, false,
			AcessosDeTeste.doPerfil("administrador"));
	final UsuarioLogado equipe = new UsuarioLogado(UUID.randomUUID(), "Equipe Movia", LESSA, true,
			AcessosDeTeste.adminMovia());

	@Test
	void ca9_oAdminDaEmpresaGeraParaQuemSoTemAcessoAEla() {
		assertThat(QuemGeraSenhaProvisoria.ADMIN_DA_EMPRESA_GERA).isTrue();
		assertThat(QuemGeraSenhaProvisoria.para(marcela, UUID.randomUUID(), false)).isEqualTo(Resposta.PODE);
	}

	@Test
	void ca11_contaDeMaisDeUmaEmpresaSoPelaEquipeMovia() {
		assertThat(QuemGeraSenhaProvisoria.para(marcela, UUID.randomUUID(), true)).isEqualTo(Resposta.SO_PELO_SUPORTE);
		assertThat(QuemGeraSenhaProvisoria.para(equipe, UUID.randomUUID(), true)).isEqualTo(Resposta.PODE);
	}

	@Test
	void ca12_aPropriaContaNunca() {
		assertThat(QuemGeraSenhaProvisoria.para(marcela, marcela.usuarioId(), false)).isEqualTo(Resposta.PROPRIA_CONTA);
		assertThat(QuemGeraSenhaProvisoria.para(equipe, equipe.usuarioId(), false)).isEqualTo(Resposta.PROPRIA_CONTA);
	}

}
