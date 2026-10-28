package br.com.movia.frota.internal;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Os campos de leitura que só a ficha do ônibus tem (demanda 037b, RN-13), além dos da lista (037a,
 * RN-19): a próxima viagem programada, as viagens programadas de hoje, a linha padrão por extenso e as
 * exigências de idade. E as viagens da aba Viagens (RN-10). Calculado na hora, pelas APIs públicas dos
 * módulos; nada é gravado.
 */
@Component
class ResumoDaFicha {

	/** A janela da aba Viagens (RN-10): 30 dias para trás e 7 para a frente [HIPÓTESE da demanda]. */
	static final int DIAS_PARA_TRAS = 30;
	static final int DIAS_PARA_FRENTE = 7;
	/** Quantas viagens cada grupo da aba mostra (RN-10). */
	static final int POR_GRUPO = 8;

	private static final String PROGRAMADA = "programada";
	/** Os status das "Últimas viagens" (RN-10). */
	private static final Set<String> JA_COMECARAM = Set.of("concluida", "nao_realizada", "cancelada", "em_andamento");

	/** @param data o dia; {@code saida} "HH:mm"; {@code linha} o código */
	record ProximaViagem(UUID id, LocalDate data, String saida, String linha) {
	}

	/** A idade máxima de um contrato (014a, exigências); nula quando o contrato não tem limite. */
	record Exigencia(String cliente, Integer idadeMaxima) {
	}

	/**
	 * @param proximaViagem de hoje até 7 dias; nula sem nenhuma e para a manutenção
	 * @param viagensProgramadasDeHoje quantas viagens programadas de hoje ainda estão com o ônibus (RN-5)
	 * @param exigencias do contrato da linha padrão ou, na reserva, dos contratos vigentes com idade máxima;
	 *        nula para a manutenção (RN-8)
	 * @param fotos as fotos atuais da galeria (054, RN-6)
	 */
	record Ficha(ProximaViagem proximaViagem, int viagensProgramadasDeHoje, List<Exigencia> exigencias,
			FotosDoOnibus.Fotos fotos) {

		/** A ficha com as fotos da galeria (054, RN-6). */
		Ficha comFotos(FotosDoOnibus.Fotos atuais) {
			return new Ficha(proximaViagem, viagensProgramadasDeHoje, exigencias, atuais);
		}

	}

	/**
	 * Uma linha da aba Viagens (RN-11).
	 * @param linha o código; {@code linhaNome} "Itabirito (Centro) → Mina Pedra Alta"
	 * @param status gravado: {@code programada}, {@code em_andamento}, {@code concluida},
	 *        {@code cancelada} ou {@code nao_realizada}
	 * @param acimaDaTolerancia atraso maior que a tolerância do contrato (018a, RN-3)
	 */
	record ViagemDoOnibus(UUID id, String numero, LocalDate data, String saidaPrevista, String cliente, String linha,
			String linhaNome, String turno, String sentido, String motorista, String status, int atrasoMin,
			boolean acimaDaTolerancia, boolean extra) {
	}

	record ViagensDoOnibus(List<ViagemDoOnibus> ultimas, List<ViagemDoOnibus> proximas) {
	}

	private final ViagensDaEmpresa viagens;
	private final ContratosDaEmpresa contratos;
	private final LinhasDaEmpresa linhas;
	private final DocumentosDosDonos documentos;

	ResumoDaFicha(ViagensDaEmpresa viagens, ContratosDaEmpresa contratos, LinhasDaEmpresa linhas,
			DocumentosDosDonos documentos) {
		this.viagens = viagens;
		this.contratos = contratos;
		this.linhas = linhas;
		this.documentos = documentos;
	}

	/**
	 * @param linhaPadrao a da lista (037a, RN-11); nula na reserva
	 * @param veLinhas falso para a manutenção: sem próxima viagem (tem a linha) e sem exigências
	 */
	Ficha calcular(Veiculo v, SituacaoDaLista.LinhaPadrao linhaPadrao, boolean veLinhas) {
		LocalDate hoje = documentos.hoje();
		List<ViagensDaEmpresa.Resumo> programadas = viagens.doVeiculo(v.getId(), hoje, hoje.plusDays(DIAS_PARA_FRENTE))
			.stream()
			.filter(t -> PROGRAMADA.equals(t.status()))
			.toList();
		int deHoje = (int) programadas.stream().filter(t -> hoje.equals(t.data())).count();
		if (!veLinhas) {
			return new Ficha(null, deHoje, null, FotosDoOnibus.Fotos.NENHUMA);
		}
		ProximaViagem proxima = v.isAtivo() ? programadas.stream()
			.findFirst()
			.map(t -> new ProximaViagem(t.id(), t.data(), t.saidaPrevista(), t.linha()))
			.orElse(null) : null;
		return new Ficha(proxima, deHoje, exigencias(linhaPadrao), FotosDoOnibus.Fotos.NENHUMA);
	}

	/** RN-8: o contrato da linha padrão; na reserva, os vigentes com idade máxima, na ordem das linhas. */
	private List<Exigencia> exigencias(SituacaoDaLista.LinhaPadrao linhaPadrao) {
		if (linhaPadrao != null) {
			return List.of(new Exigencia(linhaPadrao.cliente(), linhaPadrao.idadeMaxima()));
		}
		Map<UUID, Integer> idades = contratos.idadesMaximas();
		return contratos.listar()
			.stream()
			.filter(c -> c.situacao() == ContratosDaEmpresa.Situacao.VIGENTE && idades.containsKey(c.id()))
			.sorted(Comparator.comparing(ContratosDaEmpresa.Resumo::id, linhas.contratosNaOrdemDasLinhas()))
			.map(c -> new Exigencia(c.cliente(), idades.get(c.id())))
			.toList();
	}

	/** RN-10: as últimas (de hoje para trás) e as próximas (programadas), até 8 cada, na janela. */
	ViagensDoOnibus viagens(UUID veiculo) {
		LocalDate hoje = documentos.hoje();
		List<ViagensDaEmpresa.Resumo> janela = viagens.doVeiculo(veiculo, hoje.minusDays(DIAS_PARA_TRAS),
				hoje.plusDays(DIAS_PARA_FRENTE));
		Map<UUID, String> nomes = linhas.listar(null)
			.stream()
			.collect(Collectors.toMap(LinhasDaEmpresa.Resumo::id, LinhasDaEmpresa.Resumo::nome));
		Comparator<ViagensDaEmpresa.Resumo> cronologica = Comparator.comparing(ViagensDaEmpresa.Resumo::data)
			.thenComparing(t -> t.saidaPrevista() == null ? "99:99" : t.saidaPrevista())
			.thenComparing(ViagensDaEmpresa.Resumo::numero);
		List<ViagemDoOnibus> ultimas = janela.stream()
			.filter(t -> JA_COMECARAM.contains(t.status()) && !t.data().isAfter(hoje))
			.sorted(cronologica.reversed())
			.limit(POR_GRUPO)
			.map(t -> linha(t, nomes))
			.toList();
		List<ViagemDoOnibus> proximas = janela.stream()
			.filter(t -> PROGRAMADA.equals(t.status()) && !t.data().isBefore(hoje))
			.sorted(cronologica)
			.limit(POR_GRUPO)
			.map(t -> linha(t, nomes))
			.toList();
		return new ViagensDoOnibus(ultimas, proximas);
	}

	private static ViagemDoOnibus linha(ViagensDaEmpresa.Resumo t, Map<UUID, String> nomes) {
		return new ViagemDoOnibus(t.id(), t.numero(), t.data(), t.saidaPrevista(), t.cliente(), t.linha(),
				nomes.get(t.linhaId()), t.turno(), t.sentido(), t.motorista(), t.status(), t.atrasoMin(),
				t.acimaDaTolerancia(), "extra".equals(t.tipo()));
	}

}
