package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DocumentosDosDonos.SituacaoDocumental;
import br.com.movia.documentos.DocumentosDosDonos.Vencido;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.escala.internal.CalculoDosCandidatos.MotoristaDaEmpresa;
import br.com.movia.escala.internal.CalculoDosCandidatos.Quadro;
import br.com.movia.escala.internal.CalculoDosCandidatos.VeiculoDaFrota;
import br.com.movia.escala.internal.CalculoDosCandidatos.ViagemDoDia;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.viagens.DisponibilidadeParaViagens.Grupo;
import br.com.movia.viagens.DisponibilidadeParaViagens.Horario;
import br.com.movia.viagens.DisponibilidadeParaViagens.Opcao;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Quem está livre para a viagem nova (018d, RN-3 e RN-4), sem banco: o quadro de 07/10/2026 com a 037
 * (402 volta 18:05–18:30, van 1016, Paulo Barbosa), o 1009 na oficina, o 1011 com a licença de
 * fretamento vencida, Rogério Campos com o exame toxicológico vencido e Hélio Prado de férias.
 */
class DisponibilidadeNaEscalaTest {

	static final LocalDate D1 = LocalDate.of(2026, 10, 7);
	static final UUID LINHA = UUID.randomUUID();
	static final UUID TURNO = UUID.randomUUID();
	static final UUID V037 = UUID.randomUUID();

	final UUID v1003 = UUID.randomUUID();
	final UUID v1009 = UUID.randomUUID();
	final UUID v1011 = UUID.randomUUID();
	final UUID v1016 = UUID.randomUUID();
	final UUID v1018 = UUID.randomUUID();
	final UUID v1020 = UUID.randomUUID();
	final UUID paulo = UUID.randomUUID();
	final UUID anderson = UUID.randomUUID();
	final UUID rogerio = UUID.randomUUID();
	final UUID helio = UUID.randomUUID();
	final UUID antigo = UUID.randomUUID();

	DisponibilidadeNaEscala disponibilidade;

	@BeforeEach
	void quadro() {
		List<VeiculoDaFrota> frota = List.of(new VeiculoDaFrota(v1003, "1003", "onibus", 46, 2022, true, true),
				new VeiculoDaFrota(v1009, "1009", "onibus", 46, 2019, true, true),
				new VeiculoDaFrota(v1011, "1011", "onibus", 46, 2018, true, true),
				new VeiculoDaFrota(v1016, "1016", "van", 16, 2023, true, true),
				new VeiculoDaFrota(v1018, "1018", "van", 16, 2024, true, true),
				new VeiculoDaFrota(v1020, "1020", "onibus", 46, 2010, false, false));
		List<MotoristaDaEmpresa> motoristas = List.of(new MotoristaDaEmpresa(paulo, "Paulo Barbosa", true),
				new MotoristaDaEmpresa(anderson, "Anderson Rodrigues", true),
				new MotoristaDaEmpresa(rogerio, "Rogério Campos", true),
				new MotoristaDaEmpresa(helio, "Hélio Prado", true),
				new MotoristaDaEmpresa(antigo, "Zeca Antigo", false));
		ViagemDoDia v037 = new ViagemDoDia(V037, "037", "18:05", "18:30", "programada", "regular", v1016, "1016", paulo,
				"Paulo Barbosa", null, 13);
		ViagensDaEmpresa.Resumo r037 = new ViagensDaEmpresa.Resumo(V037, "037", "V-20261007-037", D1, "18:05", "18:30",
				null, null, "CT-2025-009", null, "Atlas Log", LINHA, "402", "ADM", "volta", "regular", v1016, "1016",
				paulo, "Paulo Barbosa", null, 13, "programada", 0, false, null, false);
		Quadro q = new Quadro(D1, List.of(v037), frota, Map.of(v1009, "Na oficina", v1011, "Parado (documento)"),
				motoristas, Set.of(rogerio), Map.of(helio, "Férias até 12/10/2026"), Map.of());
		LeituraDoDia.Lido lido = new LeituraDoDia.Lido(q, List.of(r037),
				Map.of(v1009, NaOficina.NA_OFICINA, v1011, ParadoPorDocumento.PARADO),
				Map.of(helio, new LeituraDoDia.Ausencia(helio, "ferias", D1.plusDays(5), "Férias até 12/10/2026")),
				List.of(), null, Map.of(), Map.of());

		LeituraDoDia dados = mock(LeituraDoDia.class);
		when(dados.ler(D1)).thenReturn(lido);
		DocumentosDosDonos documentos = mock(DocumentosDosDonos.class);
		when(documentos.situacoes(eq(DonoTipo.VEICULO), any(), eq(D1))).thenReturn(Map.of(v1011,
				new SituacaoDocumental(true, List.of(new Vencido("Licença de fretamento", D1.minusDays(6))), List.of())));
		when(documentos.situacoes(eq(DonoTipo.MOTORISTA), any(), eq(D1))).thenReturn(Map.of(rogerio,
				new SituacaoDocumental(true, List.of(new Vencido("Exame toxicológico", D1.minusDays(20))), List.of())));
		LinhasDaEmpresa linhas = mock(LinhasDaEmpresa.class);
		when(linhas.buscar(LINHA)).thenReturn(Optional.of(new LinhasDaEmpresa.Linha(LINHA, "402", "Linha 402", null,
				"CT-2025-009", "Atlas Log", null, 25, List.of(),
				List.of(new LinhasDaEmpresa.EscalaDoTurno(TURNO, "ADM", "07:30", "17:30", v1003, "1003", null, null,
						List.of())),
				null, null, null, null, null, List.of(), true, null, null, null, 0)));
		disponibilidade = new DisponibilidadeNaEscala(dados, documentos, linhas);
	}

	@Test
	void ca1_rn3_onibus_padraoDaLinhaPrimeiro_menosLugaresComAviso_eOsIndisponiveisComOMotivo() {
		List<Opcao> opcoes = disponibilidade.veiculos(new Horario(null, D1, "17:50", "18:15", 12, LINHA, TURNO));

		assertThat(opcoes.getFirst().rotulo()).isEqualTo("1003");
		assertThat(opcoes).extracting(Opcao::rotulo).containsExactly("1003", "1018", "1009", "1011", "1016", "1020");
		assertThat(opcao(opcoes, "1018").grupo()).isEqualTo(Grupo.SUGERIDO);
		assertThat(opcao(opcoes, "1009")).extracting(Opcao::grupo, Opcao::motivo, Opcao::recusa)
			.containsExactly(Grupo.INDISPONIVEL, "na oficina", "O ônibus 1009 está na oficina — escolha outro.");
		assertThat(opcao(opcoes, "1011")).extracting(Opcao::motivo, Opcao::recusa)
			.containsExactly("licença de fretamento vencida",
					"O ônibus 1011 está com licença de fretamento vencida — escolha outro.");
		assertThat(opcao(opcoes, "1016")).extracting(Opcao::motivo, Opcao::recusa)
			.containsExactly("já está na volta das 18:05", "O ônibus 1016 já está na volta das 18:05 — escolha outro.");
		assertThat(opcao(opcoes, "1020")).extracting(Opcao::ativo, Opcao::motivo).containsExactly(false, "desativado");
	}

	@Test
	void rn4_comMaisPassageirosQueLugares_aVanVaiParaOutrosComOAviso_semRecusa() {
		List<Opcao> opcoes = disponibilidade.veiculos(new Horario(null, D1, "17:50", "18:15", 20, LINHA, TURNO));

		assertThat(opcao(opcoes, "1018")).extracting(Opcao::grupo, Opcao::motivo, Opcao::recusa)
			.containsExactly(Grupo.OUTRO, "O 1018 tem 16 lugares para 20 passageiros previstos.", null);
		assertThat(opcoes).extracting(Opcao::rotulo).startsWith("1003", "1018");
	}

	@Test
	void ca1_rn3_motoristas_sugeridosPeloNome_eOsIndisponiveisComOMotivo() {
		List<Opcao> opcoes = disponibilidade.motoristas(new Horario(null, D1, "17:50", "18:15", 12, LINHA, TURNO));

		assertThat(opcoes).extracting(Opcao::rotulo)
			.containsExactly("Anderson Rodrigues", "Hélio Prado", "Paulo Barbosa", "Rogério Campos", "Zeca Antigo");
		assertThat(opcao(opcoes, "Anderson Rodrigues").grupo()).isEqualTo(Grupo.SUGERIDO);
		assertThat(opcao(opcoes, "Paulo Barbosa")).extracting(Opcao::motivo, Opcao::recusa)
			.containsExactly("já está na volta das 18:05", "Paulo Barbosa já está na volta das 18:05 — escolha outro.");
		assertThat(opcao(opcoes, "Rogério Campos")).extracting(Opcao::motivo, Opcao::recusa)
			.containsExactly("exame toxicológico vencido",
					"Rogério Campos está com exame toxicológico vencido — escolha outro.");
		assertThat(opcao(opcoes, "Hélio Prado")).extracting(Opcao::motivo).isEqualTo("de férias");
		assertThat(opcao(opcoes, "Zeca Antigo").ativo()).isFalse();
	}

	@Test
	void rn4_encostarNaoConta_eNaEdicaoAPropriaViagemNaoOcupa() {
		// 17:40–18:05 encosta na 037 (18:05): não se cruzam.
		assertThat(opcao(disponibilidade.motoristas(new Horario(null, D1, "17:40", "18:05", 12, LINHA, TURNO)),
				"Paulo Barbosa").grupo()).isEqualTo(Grupo.SUGERIDO);
		// Editando a própria 037, Paulo e a 1016 continuam livres.
		Horario a037 = new Horario(V037, D1, "18:10", "18:35", 13, LINHA, TURNO);
		assertThat(opcao(disponibilidade.motoristas(a037), "Paulo Barbosa").grupo()).isEqualTo(Grupo.SUGERIDO);
		assertThat(opcao(disponibilidade.veiculos(a037), "1016").grupo()).isEqualTo(Grupo.SUGERIDO);
	}

	@Test
	void textos_generoDoDocumentoVencido() {
		assertThat(DisponibilidadeNaEscala.feminino("Licença de fretamento")).isTrue();
		assertThat(DisponibilidadeNaEscala.feminino("CNH")).isTrue();
		assertThat(DisponibilidadeNaEscala.feminino("Aferição do cronotacógrafo")).isTrue();
		assertThat(DisponibilidadeNaEscala.feminino("Exame toxicológico")).isFalse();
		assertThat(DisponibilidadeNaEscala.feminino("CRLV")).isFalse();
		assertThat(DisponibilidadeNaEscala.feminino("Seguro APP/RC")).isFalse();
	}

	private static Opcao opcao(List<Opcao> opcoes, String rotulo) {
		return opcoes.stream().filter(o -> o.rotulo().equals(rotulo)).findFirst().orElseThrow();
	}

}
