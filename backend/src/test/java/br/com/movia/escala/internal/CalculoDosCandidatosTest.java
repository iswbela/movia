package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.escala.TrocasNaEscala.Candidato;
import br.com.movia.escala.TrocasNaEscala.Grupo;
import br.com.movia.escala.VeiculosIndisponiveis.Motivo;
import br.com.movia.escala.internal.CalculoDosCandidatos.Exigencia;
import br.com.movia.escala.internal.CalculoDosCandidatos.Livre;
import br.com.movia.escala.internal.CalculoDosCandidatos.MotoristaDaEmpresa;
import br.com.movia.escala.internal.CalculoDosCandidatos.Quadro;
import br.com.movia.escala.internal.CalculoDosCandidatos.Quando;
import br.com.movia.escala.internal.CalculoDosCandidatos.Sugestao;
import br.com.movia.escala.internal.CalculoDosCandidatos.VeiculoDaFrota;
import br.com.movia.escala.internal.CalculoDosCandidatos.ViagemDoDia;
import br.com.movia.escala.internal.CalculoDosConflitos.Conflito;

/**
 * Quem pode substituir quem (015b, RN-2 a RN-6 e RN-12), sem banco, com um recorte da massa de D
 * (06/10/2026, 06:40): as viagens dos conflitos CF-1, CF-2 e CF-3, a 015 da Atlas e as viagens que ocupam
 * os vizinhos.
 */
class CalculoDosCandidatosTest {

	static final LocalDate D = LocalDate.of(2026, 10, 6);
	static final UUID PEDRA_ALTA = UUID.randomUUID();
	static final UUID FERROVALE = UUID.randomUUID();
	static final UUID ATLAS = UUID.randomUUID();
	static final Motivo NA_OFICINA = new Motivo("na_oficina", "Na oficina", "está na oficina", "está na oficina");
	static final Motivo PARADO = new Motivo("parado_documento", "Parado (documento)", "está parado", "está parada");

	/** A massa recortada, que cada teste pode mudar antes de calcular. */
	static final class Massa {

		final Map<String, VeiculoDaFrota> veiculos = new LinkedHashMap<>();
		final Map<String, MotoristaDaEmpresa> motoristas = new LinkedHashMap<>();
		final List<ViagemDoDia> viagens = new ArrayList<>();
		final Map<UUID, Motivo> indisponiveis = new HashMap<>();
		final Set<UUID> naoPodem = new HashSet<>();
		final Map<UUID, String> ausencias = new HashMap<>();
		final Map<UUID, Exigencia> exigencias = new HashMap<>();

		Massa() {
			onibus("1001", 44, 2019, true);
			onibus("1003", 44, 2021, true);
			onibus("1004", 46, 2022, true);
			onibus("1005", 44, 2020, true);
			onibus("1007", 46, 2023, true);
			onibus("1008", 46, 2016, true);
			onibus("1009", 46, 2017, true);
			onibus("1010", 46, 2024, true);
			onibus("1011", 46, 2018, true);
			veiculo("1012", "micro", 30, 2022, true);
			veiculo("1013", "micro", 30, 2019, false);
			veiculo("1014", "micro", 32, 2020, false);
			veiculo("1015", "micro", 30, 2021, true);
			veiculo("1016", "van", 16, 2023, true);
			veiculo("1017", "van", 16, 2021, true);
			veiculo("1018", "van", 16, 2024, true);
			for (String nome : List.of("Ademir Pereira", "Adriano Gomes", "Anderson Rodrigues", "Bruno Carvalho",
					"Hélio Prado", "Luiz Batista", "Marcos Nogueira", "Paulo Barbosa", "Rafael Freitas", "Rogério Campos",
					"Thiago Santos", "Vinícius Lima")) {
				motoristas.put(nome, new MotoristaDaEmpresa(UUID.randomUUID(), nome, true));
			}
			indisponiveis.put(v("1009"), NA_OFICINA);
			indisponiveis.put(v("1015"), NA_OFICINA);
			indisponiveis.put(v("1011"), PARADO);
			naoPodem.add(m("Rogério Campos"));
			ausencias.put(m("Luiz Batista"), "Folga");
			ausencias.put(m("Rafael Freitas"), "Férias até 20/10/2026");
			exigencias.put(PEDRA_ALTA, new Exigencia(8, "onibus", true));
			exigencias.put(FERROVALE, new Exigencia(10, "onibus", false));
			exigencias.put(ATLAS, new Exigencia(6, "micro ou van", true));

			viagem("007", "05:10", "05:50", "concluida", "regular", "1007", "Vinícius Lima", FERROVALE, 40);
			viagem("010", "06:05", "07:20", "em_andamento", "regular", "1001", "Ademir Pereira", PEDRA_ALTA, 40);
			viagem("012", "06:05", "06:50", "em_andamento", "regular", "1003", "Rogério Campos", PEDRA_ALTA, 38);
			viagem("014", "07:05", "07:40", "em_andamento", "regular", "1017", "Hélio Prado", ATLAS, 12);
			viagem("015", "07:05", "07:50", "programada", "regular", "1012", "Thiago Santos", ATLAS, 25);
			viagem("017", "07:25", "07:50", "programada", "regular", "1016", "Paulo Barbosa", ATLAS, 12);
			viagem("021", "12:35", "13:15", "programada", "regular", "1014", "Thiago Santos", ATLAS, 20);
			viagem("022", "12:40", "13:20", "programada", "regular", "1013", "Marcos Nogueira", ATLAS, 20);
			viagem("020", "13:20", "14:00", "programada", "regular", "1004", "Ademir Pereira", PEDRA_ALTA, 40);
			viagem("031", "14:10", "14:50", "programada", "regular", "1009", "Bruno Carvalho", FERROVALE, 40);
			viagem("032", "14:10", "14:55", "programada", "regular", "1005", "Vinícius Lima", FERROVALE, 40);
			viagem("034", "15:05", "15:45", "programada", "regular", "1009", "Vinícius Lima", FERROVALE, 36);
			viagem("053", "17:40", "18:20", "programada", "extra", "1016", "Paulo Barbosa", ATLAS, 12);
			viagem("037", "18:05", "18:30", "programada", "regular", "1016", "Paulo Barbosa", ATLAS, 13);
			viagem("042", "21:05", "21:50", "programada", "regular", "1003", "Rogério Campos", PEDRA_ALTA, 38);
			viagem("043", "21:20", "21:50", "programada", "regular", "1004", "Marcos Nogueira", PEDRA_ALTA, 38);
			viagem("051", "23:53", "00:33", "programada", "regular", "1009", "Bruno Carvalho", FERROVALE, 40);
		}

		void onibus(String prefixo, int lugares, int ano, boolean ar) {
			veiculo(prefixo, "onibus", lugares, ano, ar);
		}

		void veiculo(String prefixo, String tipo, int lugares, int ano, boolean ar) {
			veiculos.put(prefixo, new VeiculoDaFrota(UUID.randomUUID(), prefixo, tipo, lugares, ano, ar, true));
		}

		void viagem(String numero, String saida, String chegada, String status, String tipo, String prefixo,
				String motorista, UUID contrato, Integer previstos) {
			viagens.add(new ViagemDoDia(UUID.randomUUID(), numero, saida, chegada, status, tipo, v(prefixo), prefixo,
					m(motorista), motorista, contrato, previstos));
		}

		UUID v(String prefixo) {
			return veiculos.get(prefixo).id();
		}

		UUID m(String nome) {
			return motoristas.get(nome).id();
		}

		ViagemDoDia viagem(String numero) {
			return viagens.stream().filter(x -> x.numero().equals(numero)).findFirst().orElseThrow();
		}

		Quadro quadro() {
			Map<UUID, String> rotulos = new HashMap<>();
			indisponiveis.forEach((id, motivo) -> rotulos.put(id, motivo.rotulo()));
			return new Quadro(D, List.copyOf(viagens), List.copyOf(veiculos.values()), rotulos,
					List.copyOf(motoristas.values()), Set.copyOf(naoPodem), Map.copyOf(ausencias),
					Map.copyOf(exigencias));
		}

		List<Conflito> conflitos() {
			Map<UUID, String> tipos = new HashMap<>();
			veiculos.values().forEach(x -> tipos.put(x.id(), x.tipo()));
			return CalculoDosConflitos.calcular(viagens.stream()
				.map(x -> new CalculoDosConflitos.Viagem(x.id(), x.numero(), x.saida(), x.chegada(), x.status(),
						x.tipo(), x.veiculoId(), x.veiculo(), tipos.get(x.veiculoId()), x.motoristaId(), x.motorista()))
				.toList(), indisponiveis, naoPodem);
		}

		Map<String, Sugestao> sugestoes() {
			return CalculoDosCandidatos.sugestoes(quadro(), conflitos());
		}

		/** Os conflitos com os motoristas ausentes (034, RN-10): motorista → "de folga". */
		Map<String, Sugestao> sugestoesComAusentes(Map<UUID, String> ausentes) {
			Map<UUID, String> tipos = new HashMap<>();
			veiculos.values().forEach(x -> tipos.put(x.id(), x.tipo()));
			List<Conflito> conflitos = CalculoDosConflitos.calcular(viagens.stream()
				.map(x -> new CalculoDosConflitos.Viagem(x.id(), x.numero(), x.saida(), x.chegada(), x.status(),
						x.tipo(), x.veiculoId(), x.veiculo(), tipos.get(x.veiculoId()), x.motoristaId(), x.motorista()))
				.toList(), indisponiveis, naoPodem, Map.of(), Map.of(), ausentes);
			return CalculoDosCandidatos.sugestoes(quadro(), conflitos);
		}

	}

	static Sugestao doTipo(Map<String, Sugestao> sugestoes, String tipo) {
		return sugestoes.values().stream().filter(s -> s.tipoDoConflito().equals(tipo)).findFirst().orElseThrow();
	}

	static Candidato candidato(List<Candidato> lista, String rotulo) {
		return lista.stream().filter(c -> c.rotulo().equals(rotulo)).findFirst().orElseThrow();
	}

	@Test
	void ca2_asSugestoesDaMassa_cf2Adriano_cf1O1007NasTres_cf3AVan1018EAndersonNaExtra() {
		Map<String, Sugestao> s = new Massa().sugestoes();

		Sugestao cf2 = doTipo(s, "MOTORISTA_NAO_PODE_DIRIGIR");
		assertThat(cf2.texto()).isEqualTo("Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo.");
		assertThat(cf2.viagens()).extracting(ViagemDoDia::numero).containsExactly("042");
		assertThat(cf2.botao()).isEqualTo("Aplicar sugestão");
		assertThat(cf2.motivo()).isEqualTo("Escala: motorista não pode dirigir");

		Sugestao cf1 = doTipo(s, "VEICULO_INDISPONIVEL");
		assertThat(cf1.texto()).isEqualTo(
				"Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.");
		assertThat(cf1.botao()).isEqualTo("Aplicar sugestão nas 3 viagens");
		assertThat(cf1.viagens()).extracting(ViagemDoDia::numero).containsExactly("031", "034", "051");
		assertThat(cf1.veiculo().rotulo()).isEqualTo("1007");
		assertThat(cf1.motorista()).isNull();
		assertThat(cf1.selo()).isEqualTo("Sugerido: substitui o 1009");

		Sugestao cf3 = doTipo(s, "SOBREPOSICAO");
		assertThat(cf3.texto()).isEqualTo("Fazer a extra 053 com a van 1018 e o folguista Anderson Rodrigues.");
		assertThat(cf3.viagens()).extracting(ViagemDoDia::numero).containsExactly("053");
		assertThat(cf3.selo()).isEqualTo("Sugerido: faz a extra 053");
	}

	@Test
	void ca2_comOAdrianoDeFolga_oCf2VaiParaOAnderson_eOCf3ParaOProximoApto() {
		Massa massa = new Massa();
		massa.ausencias.put(massa.m("Adriano Gomes"), "Folga");

		Map<String, Sugestao> s = massa.sugestoes();

		assertThat(doTipo(s, "MOTORISTA_NAO_PODE_DIRIGIR").motorista().rotulo()).isEqualTo("Anderson Rodrigues");
		// Sem folguista sobrando, o próximo apto pela ordem da RN-5 é o primeiro pelo nome, livre no horário.
		Sugestao cf3 = doTipo(s, "SOBREPOSICAO");
		assertThat(cf3.motorista().rotulo()).isEqualTo("Ademir Pereira");
		assertThat(cf3.texto()).isEqualTo("Fazer a extra 053 com a van 1018 e Ademir Pereira.");
	}

	@Test
	void ca2_semVeiculoAptoNasTresViagens_semBotaoEComOAviso() {
		Massa massa = new Massa();
		// Os ônibus livres na oficina; os outros estão ocupados ou não atendem ao contrato (tipo ônibus).
		for (String prefixo : List.of("1001", "1003", "1004", "1005", "1007", "1008", "1010")) {
			massa.indisponiveis.put(massa.v(prefixo), NA_OFICINA);
		}

		Sugestao cf1 = massa.sugestoes().get("veiculo-" + massa.v("1009"));

		assertThat(cf1.texto()).isEqualTo("Nenhum veículo atende a todas as regras. Use 'Trocar' para escolher.");
		assertThat(cf1.aplicavel()).isFalse();
		assertThat(cf1.botao()).isNull();
		assertThat(cf1.veiculo()).isNull();
	}

	@Test
	void rn6_oSugeridoNumConflitoNaoESugeridoEmOutro() {
		Map<String, Sugestao> s = new Massa().sugestoes();

		// Adriano fica com o CF-2 (o primeiro pela saída), e a extra 053 vai para o Anderson.
		assertThat(doTipo(s, "MOTORISTA_NAO_PODE_DIRIGIR").motorista().rotulo()).isEqualTo("Adriano Gomes");
		assertThat(doTipo(s, "SOBREPOSICAO").motorista().rotulo()).isEqualTo("Anderson Rodrigues");
	}

	@Test
	void ca4_trocarMotoristaDa042_aptosPrimeiro_sugeridoOAdriano_eOsQueNaoPodemComOMotivo() {
		Massa massa = new Massa();

		List<Candidato> lista = CalculoDosCandidatos.motoristas(massa.quadro(), List.of(massa.viagem("042")));

		assertThat(lista.subList(0, 2)).extracting(Candidato::rotulo)
			.containsExactly("Adriano Gomes", "Anderson Rodrigues");
		assertThat(lista.get(0).sugerido()).isTrue();
		assertThat(lista.get(1).sugerido()).isFalse();
		assertThat(lista.get(0).descricao()).isEqualTo("pode dirigir · livre o dia todo");
		assertThat(candidato(lista, "Marcos Nogueira")).satisfies(c -> {
			assertThat(c.grupo()).isEqualTo(Grupo.NAO_PODE);
			assertThat(c.motivo()).isEqualTo("Ocupado: viagem 043 (21:20–21:50)");
		});
		assertThat(candidato(lista, "Luiz Batista").motivo()).isEqualTo("Folga");
		assertThat(candidato(lista, "Rafael Freitas").motivo()).isEqualTo("Férias até 20/10/2026");
		// O atual (Rogério Campos) não entra na lista (RN-5: "menos o atual").
		assertThat(lista).extracting(Candidato::rotulo).doesNotContain("Rogério Campos");
		// Os que não podem vêm por último.
		assertThat(lista.getLast().grupo()).isEqualTo(Grupo.NAO_PODE);
	}

	@Test
	void ca4_trocarVeiculoDa015_nenhumApto_osQueNaoAtendemEOsQueNaoPodem() {
		Massa massa = new Massa();

		List<Candidato> lista = CalculoDosCandidatos.veiculos(massa.quadro(), List.of(massa.viagem("015")));

		assertThat(lista).noneMatch(c -> c.grupo() == Grupo.APTO);
		assertThat(lista).noneMatch(Candidato::sugerido);
		assertThat(candidato(lista, "1013").grupo()).isEqualTo(Grupo.NAO_ATENDE);
		assertThat(candidato(lista, "1013").motivo()).startsWith("sem ar-condicionado (exigido pelo contrato)");
		assertThat(candidato(lista, "1014").motivo()).isEqualTo("sem ar-condicionado (exigido pelo contrato)");
		assertThat(candidato(lista, "1018").motivo()).isEqualTo("16 lugares para 25 previstos");
		assertThat(candidato(lista, "1007").motivo()).isEqualTo("tipo não atende (micro ou van)");
		assertThat(candidato(lista, "1016").motivo()).isEqualTo("Ocupado: viagem 017 (07:25–07:50)");
		assertThat(candidato(lista, "1017").motivo()).isEqualTo("Ocupado: viagem 014 (07:05–07:40)");
		assertThat(candidato(lista, "1015").motivo()).isEqualTo("Na oficina");
		assertThat(candidato(lista, "1011").motivo()).isEqualTo("Parado (documento)");
		assertThat(lista).extracting(Candidato::rotulo).doesNotContain("1012");
		// Não atende antes de não pode.
		int ultimoQueNaoAtende = lista.indexOf(candidato(lista, "1018"));
		assertThat(lista.subList(0, ultimoQueNaoAtende + 1)).allMatch(c -> c.grupo() == Grupo.NAO_ATENDE);
	}

	@Test
	void rn5_ordemDosVeiculos_reservaMesmoTipoMenosLugaresEPrefixo_eAJanelaLivre() {
		Massa massa = new Massa();

		List<Candidato> lista = CalculoDosCandidatos.veiculos(massa.quadro(),
				List.of(massa.viagem("031"), massa.viagem("034"), massa.viagem("051")));

		assertThat(lista).filteredOn(c -> c.grupo() == Grupo.APTO)
			.extracting(Candidato::rotulo)
			.startsWith("1007", "1008", "1010");
		assertThat(lista.getFirst().descricao()).isEqualTo("46 lugares · 2023 · livre o dia todo");
		// O 1005 tem a 032 às 14:10: ocupado na 031, e a troca das três não pode usá-lo (RN-3).
		assertThat(candidato(lista, "1005").motivo()).isEqualTo("Ocupado: viagem 032 (14:10–14:55)");

		List<Candidato> paraA042 = CalculoDosCandidatos.veiculos(massa.quadro(), List.of(massa.viagem("042")));
		// O 1004 tem a 020 (13:20–14:00) e a 043 (21:20–21:50): ocupado na 042.
		assertThat(candidato(paraA042, "1004").grupo()).isEqualTo(Grupo.NAO_PODE);
		List<Candidato> paraA034 = CalculoDosCandidatos.veiculos(massa.quadro(), List.of(massa.viagem("034")));
		assertThat(candidato(paraA034, "1004").descricao()).isEqualTo("46 lugares · 2022 · livre das 14:00 às 21:20");
	}

	@Test
	void rn4_tipoSemExigenciaServeParaTodos_eAIdadeEhOAnoDeDMenosOAnoDoVeiculo() {
		assertThat(CalculoDosCandidatos.tipoAtende("van", null)).isTrue();
		assertThat(CalculoDosCandidatos.tipoAtende("van", "micro ou van")).isTrue();
		assertThat(CalculoDosCandidatos.tipoAtende("onibus", "micro ou van")).isFalse();
		assertThat(CalculoDosCandidatos.tipoAtende("onibus", "Ônibus")).isTrue();

		Massa massa = new Massa();
		List<Candidato> lista = CalculoDosCandidatos.veiculos(massa.quadro(), List.of(massa.viagem("015")));
		// 1013 é de 2019: 7 anos, acima dos 6 da Atlas.
		assertThat(candidato(lista, "1013").motivo())
			.isEqualTo("sem ar-condicionado (exigido pelo contrato); 7 anos de uso (o contrato aceita até 6)");
	}

	@Test
	void ca9_livresAgora_osDoDiaTodoComOSelo_osEntreViagens_eOsQueNaoPodemPorUltimo() {
		Massa massa = new Massa();
		Map<UUID, String> selos = new HashMap<>();
		massa.sugestoes().values().forEach(s -> {
			if (s.veiculo() != null) {
				selos.put(s.veiculo().id(), s.selo());
			}
			if (s.motorista() != null) {
				selos.put(s.motorista().id(), s.selo());
			}
		});

		List<Livre> veiculos = CalculoDosCandidatos.veiculosLivresAgora(massa.quadro(), CalculoDosConflitos.minutos("06:40"),
				selos);

		assertThat(veiculos).filteredOn(l -> l.quando() == Quando.DIA_TODO)
			.extracting(Livre::rotulo)
			.containsExactly("1007", "1008", "1010", "1018");
		assertThat(veiculos.getFirst().sugerido()).isEqualTo("Sugerido: substitui o 1009");
		assertThat(veiculos.stream().filter(l -> l.rotulo().equals("1018")).findFirst().orElseThrow().sugerido())
			.isEqualTo("Sugerido: faz a extra 053");
		assertThat(veiculos).filteredOn(l -> l.quando() == Quando.ENTRE_VIAGENS)
			.extracting(Livre::rotulo, Livre::texto)
			.contains(org.assertj.core.groups.Tuple.tuple("1004", "próxima viagem às 13:20"),
					org.assertj.core.groups.Tuple.tuple("1012", "próxima viagem às 07:05"),
					org.assertj.core.groups.Tuple.tuple("1016", "próxima viagem às 07:25"));
		assertThat(veiculos).filteredOn(l -> l.quando() == Quando.NAO_PODE)
			.extracting(Livre::rotulo, Livre::texto)
			.containsExactly(org.assertj.core.groups.Tuple.tuple("1009", "Na oficina"),
					org.assertj.core.groups.Tuple.tuple("1015", "Na oficina"),
					org.assertj.core.groups.Tuple.tuple("1011", "Parado (documento)"));
		// Em viagem agora: não aparecem.
		assertThat(veiculos).extracting(Livre::rotulo).doesNotContain("1001", "1003", "1017");

		List<Livre> motoristas = CalculoDosCandidatos.motoristasLivresAgora(massa.quadro(),
				CalculoDosConflitos.minutos("06:40"), selos);
		assertThat(motoristas.subList(0, 2)).extracting(Livre::rotulo, Livre::texto)
			.containsExactly(org.assertj.core.groups.Tuple.tuple("Adriano Gomes", "livre o dia todo"),
					org.assertj.core.groups.Tuple.tuple("Anderson Rodrigues", "livre o dia todo"));
		// Em viagem agora (Rogério, Ademir, Hélio) e ausentes (Luiz, Rafael): fora da lista.
		assertThat(motoristas).extracting(Livre::rotulo)
			.doesNotContain("Rogério Campos", "Ademir Pereira", "Hélio Prado", "Luiz Batista", "Rafael Freitas");
	}

	@Test
	void ca9_semMaisViagensHoje_quandoSoSobrouProgramadaQueJaPassouDaHora() {
		Massa massa = new Massa();
		massa.viagem("099", "05:00", "05:30", "programada", "regular", "1018", "Anderson Rodrigues", ATLAS, 10);

		List<Livre> veiculos = CalculoDosCandidatos.veiculosLivresAgora(massa.quadro(), CalculoDosConflitos.minutos("06:40"),
				Map.of());

		assertThat(veiculos).filteredOn(l -> l.rotulo().equals("1018"))
			.singleElement()
			.satisfies(l -> {
				assertThat(l.quando()).isEqualTo(Quando.ENTRE_VIAGENS);
				assertThat(l.texto()).isEqualTo("sem mais viagens hoje");
			});
	}

	@Test
	void rn8_afastadoNaViagemEmAndamento_oConflitoCitaSoA042_eContinuaOPrimeiroNaOrdem() {
		Massa massa = new Massa();
		Map<UUID, String> tipos = new HashMap<>();
		massa.veiculos.values().forEach(x -> tipos.put(x.id(), x.tipo()));
		List<CalculoDosConflitos.Viagem> viagens = massa.viagens.stream()
			.map(x -> new CalculoDosConflitos.Viagem(x.id(), x.numero(), x.saida(), x.chegada(), x.status(), x.tipo(),
					x.veiculoId(), x.veiculo(), tipos.get(x.veiculoId()), x.motoristaId(), x.motorista()))
			.toList();

		List<Conflito> conflitos = CalculoDosConflitos.calcular(viagens, massa.indisponiveis, massa.naoPodem,
				Map.of(massa.m("Rogério Campos"), Set.of(massa.viagem("012").id())));

		assertThat(conflitos.getFirst().texto())
			.isEqualTo("Rogério Campos não pode dirigir e está escalado em 1 viagem: 042 (21:05).");
		// A sugestão continua com o Adriano para a 042 (CA-3 da 015b).
		assertThat(doTipo(CalculoDosCandidatos.sugestoes(massa.quadro(), conflitos), "MOTORISTA_NAO_PODE_DIRIGIR")
			.motorista()
			.rotulo()).isEqualTo("Adriano Gomes");

		// Sem a 042 (já trocada), o afastamento tira o conflito de vez.
		List<CalculoDosConflitos.Viagem> semA042 = viagens.stream().filter(x -> !x.numero().equals("042")).toList();
		assertThat(CalculoDosConflitos.calcular(semA042, massa.indisponiveis, massa.naoPodem,
				Map.of(massa.m("Rogério Campos"), Set.of(massa.viagem("012").id()))))
			.noneMatch(c -> c.tipo() == CalculoDosConflitos.Tipo.MOTORISTA_NAO_PODE_DIRIGIR);
	}

	@Test
	void ca3_034_thiagoDeFolga_aSugestaoVaiParaOAndersonDepoisDoCf2_nasDuasViagens() {
		Massa massa = new Massa();
		UUID thiago = massa.m("Thiago Santos");
		massa.ausencias.put(thiago, "Folga");

		Map<String, Sugestao> s = massa.sugestoesComAusentes(Map.of(thiago, "de folga"));

		assertThat(doTipo(s, "MOTORISTA_NAO_PODE_DIRIGIR").motorista().rotulo()).isEqualTo("Adriano Gomes");
		Sugestao doThiago = doTipo(s, "MOTORISTA_AUSENTE");
		assertThat(doThiago.texto()).isEqualTo(
				"Nas viagens 015 (07:05) e 021 (12:35), escalar Anderson Rodrigues: pode dirigir e está livre nos 2 horários.");
		assertThat(doThiago.viagens()).extracting(ViagemDoDia::numero).containsExactly("015", "021");
		assertThat(doThiago.botao()).isEqualTo("Aplicar sugestão nas 2 viagens");
		assertThat(doThiago.motivo()).isEqualTo("Escala: motorista ausente");
		assertThat(doThiago.selo()).isEqualTo("Sugerido: substitui Thiago Santos");
		// Quem foi sugerido num conflito não é sugerido em outro (015b, RN-6).
		assertThat(doTipo(s, "SOBREPOSICAO").motorista().rotulo()).isNotIn("Adriano Gomes", "Anderson Rodrigues");
	}

	@Test
	void rn11_034_umaViagem_aFrasePeloHorario_eSemCandidatoOAvisoDa015b() {
		Massa massa = new Massa();
		UUID thiago = massa.m("Thiago Santos");
		massa.viagens.remove(massa.viagem("021"));
		massa.ausencias.put(thiago, "Folga");

		assertThat(doTipo(massa.sugestoesComAusentes(Map.of(thiago, "de folga")), "MOTORISTA_AUSENTE").texto())
			.isEqualTo("Às 07:05, escalar Anderson Rodrigues: pode dirigir e está livre o dia todo.");

		for (String nome : List.of("Ademir Pereira", "Adriano Gomes", "Anderson Rodrigues", "Bruno Carvalho",
				"Hélio Prado", "Marcos Nogueira", "Paulo Barbosa", "Vinícius Lima")) {
			massa.ausencias.put(massa.m(nome), "Afastamento até 08/10/2026");
		}
		Sugestao semCandidato = doTipo(massa.sugestoesComAusentes(Map.of(thiago, "de folga")), "MOTORISTA_AUSENTE");
		assertThat(semCandidato.texto())
			.isEqualTo("Nenhum motorista atende a todas as regras. Use 'Trocar' para escolher.");
		assertThat(semCandidato.aplicavel()).isFalse();
	}

	@Test
	void ca4_034_oAfastadoNaoPodeComOTextoDaAusencia() {
		Massa massa = new Massa();
		massa.ausencias.put(massa.m("Adriano Gomes"), "Afastamento até 08/10/2026");

		List<Candidato> lista = CalculoDosCandidatos.motoristas(massa.quadro(), List.of(massa.viagem("042")));

		assertThat(candidato(lista, "Adriano Gomes").grupo()).isEqualTo(Grupo.NAO_PODE);
		assertThat(candidato(lista, "Adriano Gomes").motivo()).isEqualTo("Afastamento até 08/10/2026");
		assertThat(lista.stream().filter(Candidato::sugerido).findFirst().orElseThrow().rotulo())
			.isEqualTo("Anderson Rodrigues");
	}

}
