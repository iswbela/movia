package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.escala.internal.LeituraDoDia.Alteracao;
import br.com.movia.viagens.ViagensDaEmpresa;

/** A conta do que mudou desde o último envio e a mensagem (demanda 015c, RN-3 a RN-5 e RN-7), sem banco. */
class CalculoDoEnvioTest {

	static final LocalDate D = LocalDate.of(2026, 10, 6);

	/** Veículos e motoristas da massa, com ids fixos para o teste. */
	final Map<String, UUID> ids = new HashMap<>();
	final Map<UUID, String> tipos = new HashMap<>();
	final List<Alteracao> alteracoes = new ArrayList<>();
	long ordem = 0;

	UUID id(String rotulo) {
		return ids.computeIfAbsent(rotulo, r -> UUID.nameUUIDFromBytes(r.getBytes(StandardCharsets.UTF_8)));
	}

	ViagensDaEmpresa.Resumo viagem(String numero, String saida, String chegada, String linha, String turno,
			String sentido, String tipo, String status, String veiculo, String motorista) {
		return new ViagensDaEmpresa.Resumo(id("viagem " + numero), numero, "IML-" + numero, D, saida, chegada, null,
				null, null, null, null, null, linha, turno, sentido, tipo, veiculo == null ? null : id(veiculo), veiculo,
				motorista == null ? null : id(motorista), motorista, null, 40, status, 0, false, null, false);
	}

	/** Uma alteração de troca, pendente. */
	Alteracao troca(UUID acao, String numero, String campo, String antes, String depois) {
		Alteracao a = new Alteracao(UUID.randomUUID(), acao, campo, id("viagem " + numero),
				antes == null ? null : id(antes), antes, id(depois), depois, false, false, ++ordem);
		alteracoes.add(a);
		return a;
	}

	Alteracao afastamento(String numero, String motorista) {
		Alteracao a = new Alteracao(UUID.randomUUID(), UUID.randomUUID(), "afastamento", id("viagem " + numero),
				id(motorista), motorista, null, null, false, false, ++ordem);
		alteracoes.add(a);
		return a;
	}

	/** Marca como enviada (ou desfeita) a alteração já registrada. */
	void substituir(Alteracao a, boolean enviada, boolean desfeita) {
		alteracoes.set(alteracoes.indexOf(a), new Alteracao(a.id(), a.acaoId(), a.tipo(), a.viagemId(), a.antesId(),
				a.antesRotulo(), a.depoisId(), a.depoisRotulo(), enviada, desfeita, a.ordem()));
	}

	CalculoDoEnvio.Mensagem mensagem(CalculoDoEnvio.Mudancas m, Map<UUID, String> telefones) {
		return CalculoDoEnvio.mensagem(m, "Irmãos Lessa", D, telefones);
	}

	List<ViagensDaEmpresa.Resumo> da302(String veiculo) {
		return List.of(
				viagem("031", "14:10", "14:50", "302", "B", "ida", "regular", "programada", veiculo, "Bruno Carvalho"),
				viagem("034", "15:05", "15:45", "302", "B", "ida", "regular", "programada", veiculo, "Vinícius Lima"),
				viagem("051", "23:53", "00:33", "302", "C", "volta", "regular", "programada", veiculo,
						"Bruno Carvalho"));
	}

	@Test
	void ca1_aSugestaoDo1009NasTresViagens_doisMotoristasEAMensagemExata() {
		UUID acao = UUID.randomUUID();
		for (String n : List.of("031", "034", "051")) {
			troca(acao, n, "veiculo", "1009", "1007");
		}
		tipos.put(id("1007"), "onibus");

		CalculoDoEnvio.Mudancas m = CalculoDoEnvio.calcular(alteracoes, da302("1007"), tipos, null);
		assertThat(m.quantidade()).isEqualTo(3);
		assertThat(m.alteradas()).hasSize(3);
		assertThat(m.alteracoes()).hasSize(3);
		CalculoDoEnvio.Mensagem msg = mensagem(m, Map.of());
		assertThat(msg.texto()).isEqualTo("""
				*Irmãos Lessa — escala de hoje (06/10) alterada*
				Bruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009).
				Vinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1007* (antes 1009).""");
		assertThat(msg.motoristas()).extracting(CalculoDoEnvio.Afetado::nome)
			.containsExactly("Bruno Carvalho", "Vinícius Lima");
	}

	@Test
	void ca3_035_comTelefoneDaEmpresa_oTextoEOWhatsAppDeCadaMotoristaTerminamComDuvidas() {
		UUID acao = UUID.randomUUID();
		for (String n : List.of("031", "034", "051")) {
			troca(acao, n, "veiculo", "1009", "1007");
		}
		tipos.put(id("1007"), "onibus");
		CalculoDoEnvio.Mudancas m = CalculoDoEnvio.calcular(alteracoes, da302("1007"), tipos, null);
		UUID bruno = id("Bruno Carvalho");

		CalculoDoEnvio.Mensagem msg = CalculoDoEnvio.mensagem(m, "Irmãos Lessa Transportes", D,
				Map.of(bruno, "31900001020"), "3133334444");
		assertThat(msg.texto()).isEqualTo("""
				*Irmãos Lessa Transportes — escala de hoje (06/10) alterada*
				Bruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009).
				Vinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1007* (antes 1009).
				Dúvidas: (31) 3333-4444.""");
		assertThat(msg.rodape()).isEqualTo("Dúvidas: (31) 3333-4444.");
		String link = msg.motoristas().getFirst().whatsapp();
		assertThat(java.net.URLDecoder.decode(link.substring(link.indexOf("?text=") + 6), java.nio.charset.StandardCharsets.UTF_8))
			.endsWith("(antes 1009).\nDúvidas: (31) 3333-4444.");

		// Sem telefone, a mensagem volta a ser a da 015c.
		CalculoDoEnvio.Mensagem sem = CalculoDoEnvio.mensagem(m, "Irmãos Lessa", D, Map.of(bruno, "31900001020"), null);
		assertThat(sem.texto()).doesNotContain("Dúvidas").endsWith("(antes 1009).");
		assertThat(sem.rodape()).isNull();
	}

	@Test
	void ca2_afastadoESaiuDa042_eAdrianoAssume_semCitarODocumento() {
		afastamento("012", "Rogério Campos");
		troca(UUID.randomUUID(), "042", "motorista", "Rogério Campos", "Adriano Gomes");
		tipos.put(id("1003"), "onibus");
		List<ViagensDaEmpresa.Resumo> viagens = List.of(
				viagem("012", "06:05", "06:50", "103", "A", "ida", "regular", "em_andamento", "1003", "Rogério Campos"),
				viagem("042", "21:05", "21:50", "103", "C", "ida", "regular", "programada", "1003", "Adriano Gomes"));

		CalculoDoEnvio.Mudancas m = CalculoDoEnvio.calcular(alteracoes, viagens, tipos, null);
		assertThat(m.quantidade()).isEqualTo(2);
		assertThat(m.alteradas()).containsExactly(id("viagem 042"));
		String texto = mensagem(m, Map.of()).texto();
		assertThat(texto).isEqualTo("""
				*Irmãos Lessa — escala de hoje (06/10) alterada*
				Rogério Campos: após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório. Você não faz mais a viagem 042 (21:05), linha 103.
				Adriano Gomes: você assume a viagem 042 — linha 103, ida do turno C, *21:05*, ônibus 1003.""");
		assertThat(texto.toLowerCase()).doesNotContain("toxicológico").doesNotContain("exame");
	}

	@Test
	void rn4_naExtraAssumeComExtraDepoisDoTurno_eOTipoDoVeiculoEmMinusculas() {
		troca(UUID.randomUUID(), "053", "motorista", "Paulo Barbosa", "Anderson Rodrigues");
		troca(alteracoes.getLast().acaoId(), "053", "veiculo", "1016", "1018");
		tipos.put(id("1018"), "van");
		List<ViagensDaEmpresa.Resumo> viagens = List.of(viagem("053", "17:40", "18:20", "402", "B", "ida", "extra",
				"programada", "1018", "Anderson Rodrigues"));

		String texto = mensagem(CalculoDoEnvio.calcular(alteracoes, viagens, tipos, null), Map.of()).texto();
		assertThat(texto).contains("Paulo Barbosa: você não faz mais a viagem 053 (17:40), linha 402.")
			.contains("Anderson Rodrigues: você assume a viagem 053 — linha 402, ida do turno B, extra, *17:40*, van 1018.");
	}

	@Test
	void ca3_duasTrocasNa015ViramUmaFrase_eVoltarAoQueEraTiraDaPrevia() {
		tipos.put(id("1014"), "micro");
		troca(UUID.randomUUID(), "015", "veiculo", "1012", "1013");
		troca(UUID.randomUUID(), "015", "veiculo", "1013", "1014");
		List<ViagensDaEmpresa.Resumo> com1014 = List.of(
				viagem("015", "07:05", "07:50", "401", "A", "ida", "regular", "programada", "1014", "Thiago Santos"));

		CalculoDoEnvio.Mudancas m = CalculoDoEnvio.calcular(alteracoes, com1014, tipos, null);
		assertThat(m.quantidade()).isEqualTo(1);
		assertThat(mensagem(m, Map.of()).texto()).endsWith(
				"Thiago Santos: viagem 015 (07:05), linha 401 — veículo agora é o *1014* (antes 1012).");

		troca(UUID.randomUUID(), "015", "veiculo", "1014", "1012");
		List<ViagensDaEmpresa.Resumo> com1012 = List.of(
				viagem("015", "07:05", "07:50", "401", "A", "ida", "regular", "programada", "1012", "Thiago Santos"));
		CalculoDoEnvio.Mudancas voltou = CalculoDoEnvio.calcular(alteracoes, com1012, tipos, null);
		assertThat(voltou.quantidade()).isZero();
		assertThat(voltou.alteradas()).isEmpty();
		assertThat(voltou.itens()).isEmpty();
	}

	@Test
	void ca3_depoisDoEnvioComO1007_aTrocaPara1010DizAntes1007() {
		Alteracao enviada = troca(UUID.randomUUID(), "031", "veiculo", "1009", "1007");
		substituir(enviada, true, false);
		troca(UUID.randomUUID(), "031", "veiculo", "1007", "1010");

		CalculoDoEnvio.Mudancas m = CalculoDoEnvio.calcular(alteracoes, da302("1010").subList(0, 1), tipos, null);
		assertThat(m.quantidade()).isEqualTo(1);
		assertThat(mensagem(m, Map.of()).texto())
			.endsWith("Bruno Carvalho: viagem 031 (14:10), linha 302 — veículo agora é o *1010* (antes 1007).");
	}

	@Test
	void ca5_comOCorteDaPrevia_aTrocaFeitaDepoisFicaDeFora() {
		UUID acao = UUID.randomUUID();
		for (String n : List.of("031", "034", "051")) {
			troca(acao, n, "veiculo", "1009", "1007");
		}
		Set<UUID> corte = Set.copyOf(CalculoDoEnvio.calcular(alteracoes, da302("1007"), tipos, null).alteracoes());
		// Depois de a prévia abrir, outra pessoa troca a 034 para o 1010.
		Alteracao depois = troca(UUID.randomUUID(), "034", "veiculo", "1007", "1010");
		List<ViagensDaEmpresa.Resumo> agora = new ArrayList<>(da302("1007"));
		agora.set(1, viagem("034", "15:05", "15:45", "302", "B", "ida", "regular", "programada", "1010",
				"Vinícius Lima"));

		CalculoDoEnvio.Mudancas daPrevia = CalculoDoEnvio.calcular(alteracoes, agora, tipos, corte);
		assertThat(daPrevia.quantidade()).isEqualTo(3);
		assertThat(daPrevia.alteracoes()).doesNotContain(depois.id()).hasSize(3);
		assertThat(mensagem(daPrevia, Map.of()).texto())
			.contains("Vinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1007* (antes 1009).");

		// Marcadas as da prévia, fica a da 034: 1007 → 1010.
		alteracoes.stream().filter(a -> corte.contains(a.id())).toList().forEach(a -> substituir(a, true, false));
		CalculoDoEnvio.Mudancas resto = CalculoDoEnvio.calcular(alteracoes, agora, tipos, null);
		assertThat(resto.quantidade()).isEqualTo(1);
		assertThat(mensagem(resto, Map.of()).texto())
			.endsWith("Vinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1010* (antes 1007).");
	}

	@Test
	void ca6_aAcaoDesfeitaNaoContaNemApareceNosCartoes() {
		UUID acao = UUID.randomUUID();
		List<Alteracao> da = new ArrayList<>();
		for (String n : List.of("031", "034", "051")) {
			da.add(troca(acao, n, "veiculo", "1009", "1007"));
		}
		assertThat(CalculoDoEnvio.acoesPendentes(alteracoes, da302("1007")))
			.containsExactly(new CalculoDoEnvio.AcaoPendente(acao, "1009 → 1007 nas viagens 031, 034 e 051"));

		da.forEach(a -> substituir(a, false, true));
		CalculoDoEnvio.Mudancas m = CalculoDoEnvio.calcular(alteracoes, da302("1009"), tipos, null);
		assertThat(m.quantidade()).isZero();
		assertThat(m.alteracoes()).isEmpty();
		assertThat(CalculoDoEnvio.acoesPendentes(alteracoes, da302("1009"))).isEmpty();

		// Depois do desfazer, uma troca nova compara com o valor da escala (o 1009).
		troca(UUID.randomUUID(), "031", "veiculo", "1009", "1010");
		List<ViagensDaEmpresa.Resumo> nova = List.of(
				viagem("031", "14:10", "14:50", "302", "B", "ida", "regular", "programada", "1010", "Bruno Carvalho"));
		assertThat(mensagem(CalculoDoEnvio.calcular(alteracoes, nova, tipos, null), Map.of()).texto())
			.endsWith("veículo agora é o *1010* (antes 1009).");
	}

	@Test
	void rn7_osCartoesDaTrocaDeMotoristaEDoAfastamento() {
		Alteracao afastado = afastamento("012", "Rogério Campos");
		Alteracao trocou = troca(UUID.randomUUID(), "042", "motorista", "Rogério Campos", "Adriano Gomes");
		List<ViagensDaEmpresa.Resumo> viagens = List.of(
				viagem("012", "06:05", "06:50", "103", "A", "ida", "regular", "em_andamento", "1003", "Rogério Campos"),
				viagem("042", "21:05", "21:50", "103", "C", "ida", "regular", "programada", "1003", "Adriano Gomes"));

		assertThat(CalculoDoEnvio.acoesPendentes(alteracoes, viagens)).containsExactly(
				new CalculoDoEnvio.AcaoPendente(afastado.acaoId(), "Rogério Campos afastado após a chegada da viagem 012"),
				new CalculoDoEnvio.AcaoPendente(trocou.acaoId(), "Rogério Campos → Adriano Gomes na viagem 042"));
		substituir(trocou, true, false);
		assertThat(CalculoDoEnvio.acoesPendentes(alteracoes, viagens)).extracting(CalculoDoEnvio.AcaoPendente::id)
			.containsExactly(afastado.acaoId());
	}

	@Test
	void ca4_telefoneNoFormatoBrasileiro_eOLinkDoWhatsappSoComALinhaDele() {
		UUID acao = UUID.randomUUID();
		for (String n : List.of("031", "034", "051")) {
			troca(acao, n, "veiculo", "1009", "1007");
		}
		CalculoDoEnvio.Mensagem msg = mensagem(CalculoDoEnvio.calcular(alteracoes, da302("1007"), tipos, null),
				Map.of(id("Bruno Carvalho"), "31999990001", id("Vinícius Lima"), "3133330002"));

		CalculoDoEnvio.Afetado bruno = msg.motoristas().get(0);
		assertThat(bruno.telefone()).isEqualTo("(31) 99999-0001");
		assertThat(msg.motoristas().get(1).telefone()).isEqualTo("(31) 3333-0002");
		assertThat(bruno.whatsapp()).startsWith("https://wa.me/5531999990001?text=").doesNotContain("+");
		String texto = URLDecoder.decode(bruno.whatsapp().substring(bruno.whatsapp().indexOf("?text=") + 6),
				StandardCharsets.UTF_8);
		assertThat(texto).isEqualTo("""
				*Irmãos Lessa — escala de hoje (06/10) alterada*
				Bruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009).""");
		assertThat(texto).doesNotContain("Vinícius Lima");

		assertThat(CalculoDoEnvio.formatarTelefone(null)).isNull();
		assertThat(CalculoDoEnvio.whatsapp(null, "x")).isNull();
	}

}
