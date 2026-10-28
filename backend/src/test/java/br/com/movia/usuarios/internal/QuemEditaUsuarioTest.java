package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.teste.AcessosDeTeste;
import br.com.movia.empresas.UsuarioLogado;

/** Quem muda o quê de quem (010, RN-6 a RN-9; P-6 (a) e P-7 "sim" da 008). */
class QuemEditaUsuarioTest {

	static final UsuarioLogado.EmpresaDaSessao LESSA = new UsuarioLogado.EmpresaDaSessao(UUID.randomUUID(), "IML",
			"Irmãos Lessa");

	final UsuarioLogado marcela = new UsuarioLogado(UUID.randomUUID(), "Marcela Bastos", LESSA, false,
			AcessosDeTeste.doPerfil("administrador"));
	final UsuarioLogado equipe = new UsuarioLogado(UUID.randomUUID(), "Equipe Movia", LESSA, true,
			AcessosDeTeste.adminMovia());

	@Test
	void ca4_ca5_oNomeDeQuemAcessaOutraEmpresaSoPelaEquipeMovia() {
		assertThat(QuemEditaUsuario.mudaONome(marcela, false)).isTrue();
		assertThat(QuemEditaUsuario.mudaONome(marcela, true)).isFalse();
		assertThat(QuemEditaUsuario.mudaONome(equipe, true)).isTrue();
	}

	@Test
	void ca7_ninguemMudaOProprioPerfilNemSeDesativa() {
		assertThat(QuemEditaUsuario.mudaOPerfilEDesativa(marcela, marcela.usuarioId())).isFalse();
		assertThat(QuemEditaUsuario.mudaOPerfilEDesativa(equipe, equipe.usuarioId())).isFalse();
		assertThat(QuemEditaUsuario.mudaOPerfilEDesativa(marcela, UUID.randomUUID())).isTrue();
	}

	@Test
	void ca8_ca9_soAEquipeMoviaVeEMudaOutrasEmpresas() {
		assertThat(QuemEditaUsuario.veOutrasEmpresas(marcela)).isFalse();
		assertThat(QuemEditaUsuario.veOutrasEmpresas(equipe)).isTrue();
	}

}
