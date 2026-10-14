package br.com.movia.inicio.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.movia.inicio.ContribuicaoDoInicio.Item;
import br.com.movia.inicio.ContribuicaoDoInicio.Severidade;
import br.com.movia.inicio.LugaresDoInicio;

/**
 * Polimento do Início: itens do mesmo assunto viram um cartão só, e o {@code desde} com hora ordena os
 * itens do mesmo dia (sem banco).
 */
class JuntarItensDoInicioTest {

	static final LocalDate HOJE = LocalDate.of(2026, 10, 6);

	static Item documento(String nome, LocalDate desde, String assunto) {
		return new Item("Bloqueante · documento", nome + " não pode dirigir: exame toxicológico venceu.",
				Severidade.BLOQUEANTE, "Ver documentos", "/cadastros/motoristas/1?aba=documentos", desde,
				LugaresDoInicio.SEM_MANUTENCAO, List.of(nome), assunto);
	}

	static Item escala(String texto, String hora, List<String> destaques, String assunto, String continuacao) {
		return new Item("Bloqueante · escala", texto, Severidade.BLOQUEANTE, "Ver na escala", "/escala",
				LocalDateTime.of(HOJE, LocalTime.parse(hora)), LugaresDoInicio.SEM_MANUTENCAO, destaques,
				assunto, continuacao);
	}

	@Test
	void documentoEEscalaDoMesmoMotoristaViramUmCartao_comORotuloDoDocumentoEAAcaoDaEscala() {
		List<Item> itens = new ArrayList<>(List.of(
				escala("Rogério Campos não pode dirigir e está escalado em 2 viagens: 012 e 042.", "06:05",
						List.of("Rogério Campos", "2 viagens"), "motorista-r", "Está escalado em 2 viagens: 012 e 042."),
				documento("Rogério Campos", HOJE.minusDays(1), "motorista-r"),
				escala("Ônibus 1009 está na oficina e continua escalado em 3 viagens.", "14:10",
						List.of("1009", "3 viagens"), "veiculo-v", "Continua escalado em 3 viagens.")));
		itens.sort(MontagemDoInicio.ORDEM_DOS_ITENS);

		List<Item> juntos = MontagemDoInicio.juntarPorAssunto(itens);

		assertThat(juntos).hasSize(2);
		Item rogerio = juntos.getFirst();
		assertThat(rogerio.rotulo()).isEqualTo("Bloqueante · documento");
		assertThat(rogerio.texto()).isEqualTo(
				"Rogério Campos não pode dirigir: exame toxicológico venceu. Está escalado em 2 viagens: 012 e 042.");
		assertThat(rogerio.destaques()).containsExactly("Rogério Campos", "2 viagens");
		assertThat(rogerio.acao()).isEqualTo("Ver na escala");
		assertThat(rogerio.rota()).isEqualTo("/escala");
		assertThat(rogerio.desde()).isEqualTo(HOJE.minusDays(1).atStartOfDay());
		// O 1009 não tem item de documento: fica como veio.
		assertThat(juntos.get(1).texto()).isEqualTo("Ônibus 1009 está na oficina e continua escalado em 3 viagens.");
	}

	@Test
	void semAssuntoNadaSeJunta_eNoMesmoDiaVemPrimeiroAViagemQueSaiAntes() {
		Item tarde = escala("Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo.", "17:40",
				List.of("Paulo Barbosa", "1016"), null, null);
		Item cedo = escala("Ônibus 1009 está na oficina.", "14:10", List.of("1009"), null, null);
		Item madrugada = escala("Van 1016 está parada.", "23:59", List.of("1016"), null, null);
		Item depoisDaMeiaNoite = new Item("Bloqueante · escala", "Ônibus 1011 está parado.", Severidade.BLOQUEANTE,
				"Ver na escala", "/escala", HOJE.atStartOfDay().plusMinutes(24 * 60 + 30),
				LugaresDoInicio.SEM_MANUTENCAO, List.of(), null, null);
		List<Item> itens = new ArrayList<>(List.of(depoisDaMeiaNoite, tarde, madrugada, cedo));
		itens.sort(MontagemDoInicio.ORDEM_DOS_ITENS);

		assertThat(MontagemDoInicio.juntarPorAssunto(itens)).extracting(Item::texto).containsExactly(
				"Ônibus 1009 está na oficina.", "Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo.",
				"Van 1016 está parada.", "Ônibus 1011 está parado.");
	}

	@Test
	void rn6_oItemJuntadoFicaComOResumoDoPrimeiro() {
		Item doDocumento = new Item("Bloqueante · documento", "Rogério Campos não pode dirigir.",
				Severidade.BLOQUEANTE, "Ver documentos", "/cadastros/motoristas/1?aba=documentos", HOJE.minusDays(1),
				LugaresDoInicio.SEM_MANUTENCAO, List.of("Rogério Campos"), "motorista-r",
				"Rogério Campos não pode dirigir");
		Item daEscala = new Item("Bloqueante · escala", "Rogério Campos não pode dirigir e está escalado.",
				Severidade.BLOQUEANTE, "Resolver na escala", "/escala", LocalDateTime.of(HOJE, LocalTime.of(6, 5)),
				LugaresDoInicio.SEM_MANUTENCAO, List.of("Rogério Campos"), "motorista-r", "Está escalado.",
				"Rogério Campos escalado e não pode dirigir");
		List<Item> itens = new ArrayList<>(List.of(daEscala, doDocumento));
		itens.sort(MontagemDoInicio.ORDEM_DOS_ITENS);

		Item junto = MontagemDoInicio.juntarPorAssunto(itens).getFirst();

		assertThat(junto.resumo()).isEqualTo("Rogério Campos não pode dirigir");
		assertThat(junto.acao()).isEqualTo("Resolver na escala");
	}

}
