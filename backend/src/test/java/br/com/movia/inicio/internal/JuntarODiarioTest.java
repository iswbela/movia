package br.com.movia.inicio.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.empresas.Permissao;
import br.com.movia.teste.AcessosDeTeste;
import br.com.movia.inicio.ContribuicaoDoInicio.Fato;
import br.com.movia.inicio.ContribuicaoDoInicio.Severidade;
import br.com.movia.inicio.ContribuicaoDoInicio.TipoDoFato;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.inicio.internal.MontagemDoInicio.LinhaDoDiario;

/** Demanda 031b: como o Início junta os fatos dos módulos no "Diário de hoje" (RN-2 a RN-4). */
class JuntarODiarioTest {

	static final LocalDate HOJE = LocalDate.of(2026, 10, 6);

	@Test
	void rn3_doMaisRecenteParaOMaisAntigo_eNaMesmaHoraPelaOrdemDosTipos() {
		List<LinhaDoDiario> linhas = MontagemDoInicio.diario(List.of(
				fato(TipoDoFato.OCORRENCIA, "04:31", "Passageiro", null, LugaresDoInicio.GESTAO),
				fato(TipoDoFato.TROCA, "06:40", "Ônibus 1007", null, LugaresDoInicio.GESTAO),
				fato(TipoDoFato.ATRASO, "06:31", "Linha 302", null, LugaresDoInicio.GESTAO),
				fato(TipoDoFato.AVISO, "06:40", "Micro 1014", null, LugaresDoInicio.GESTAO)), AcessosDeTeste.doPerfil("diretor"), HOJE);

		assertThat(linhas).extracting(LinhaDoDiario::destaque).containsExactly("Micro 1014", "Ônibus 1007",
				"Linha 302", "Passageiro");
		assertThat(linhas).extracting(LinhaDoDiario::hora).containsExactly("06:40", "06:40", "06:31", "04:31");
	}

	@Test
	void ca1_oMesmoFatoDeDoisModulos_ficaOTipoQueVemAntes() {
		String viagem = Fato.daViagem(UUID.randomUUID());
		String ocorrencia = Fato.daOcorrencia(UUID.randomUUID());
		List<LinhaDoDiario> linhas = MontagemDoInicio.diario(List.of(
				fato(TipoDoFato.OCORRENCIA, "06:04", "Atraso", viagem, LugaresDoInicio.GESTAO),
				fato(TipoDoFato.ATRASO, "06:04", "Linha 102", viagem, LugaresDoInicio.GESTAO),
				fato(TipoDoFato.AVISO, "05:29", "Ônibus 1009", ocorrencia, LugaresDoInicio.GESTAO),
				fato(TipoDoFato.QUEBRA, "05:28", "Ônibus 1009", ocorrencia, LugaresDoInicio.GESTAO)), AcessosDeTeste.doPerfil("diretor"),
				HOJE);

		assertThat(linhas).extracting(LinhaDoDiario::tipo).containsExactly(TipoDoFato.ATRASO, TipoDoFato.QUEBRA);
	}

	@Test
	void ca3_soOQueOPerfilVe_eOFatoEscondidoNaoApagaOOutro() {
		String ocorrencia = Fato.daOcorrencia(UUID.randomUUID());
		List<Fato> fatos = List.of(
				fato(TipoDoFato.AVISO, "06:00", "Thiago Santos", null, LugaresDoInicio.SEM_MANUTENCAO),
				fato(TipoDoFato.QUEBRA, "05:28", "Ônibus 1009", ocorrencia, Set.of(Permissao.CONFERIR_PRAZOS)),
				fato(TipoDoFato.AVISO, "05:29", "Ônibus 1009", ocorrencia, LugaresDoInicio.GESTAO));

		assertThat(MontagemDoInicio.diario(fatos, AcessosDeTeste.doPerfil("manutencao"), HOJE)).extracting(LinhaDoDiario::tipo)
			.containsExactly(TipoDoFato.AVISO);
		assertThat(MontagemDoInicio.diario(fatos, AcessosDeTeste.doPerfil("diretor"), HOJE)).extracting(LinhaDoDiario::destaque)
			.containsExactly("Thiago Santos", "Ônibus 1009");
	}

	@Test
	void ca5_ontemNaoEntra() {
		Fato ontem = new Fato(TipoDoFato.CONSERTO, LocalDateTime.of(2026, 10, 5, 16, 10), "Revisão do 1015",
				"aberta na oficina", "Em andamento", Severidade.INFORMATIVO, LugaresDoInicio.GESTAO, null);

		assertThat(MontagemDoInicio.diario(List.of(ontem), AcessosDeTeste.doPerfil("diretor"), HOJE)).isEmpty();
	}

	private static Fato fato(TipoDoFato tipo, String hora, String destaque, String assunto, Set<Permissao> perfis) {
		return new Fato(tipo, HOJE.atTime(java.time.LocalTime.parse(hora)), destaque, "texto", "Selo",
				Severidade.NEUTRO, perfis, assunto);
	}

}
