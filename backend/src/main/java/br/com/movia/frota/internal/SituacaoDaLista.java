package br.com.movia.frota.internal;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.manutencao.ManutencaoDaFrota;
import br.com.movia.manutencao.OnibusNaOficina;
import br.com.movia.manutencao.ProximaPreventiva;
import br.com.movia.pendencias.ProblemasQueImpedemRodar;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Os campos de leitura da lista de ônibus (demanda 037a, RN-19), calculados na hora e nunca gravados:
 * a situação do dia (RN-2), a viagem em andamento, a linha padrão (RN-11), o próximo vencimento
 * (RN-13), o pior documento, a manutenção e o problema avisado em aberto (RN-7 e RN-8). É o único
 * lugar que decide a situação da lista. Cada módulo é lido uma vez para a frota inteira, pela API
 * pública dele, nunca uma consulta por ônibus.
 */
@Component
class SituacaoDaLista {

	/** Situação do dia, na precedência da RN-2. */
	static final String DESATIVADO = "desativado";
	static final String PARADO = "parado";
	static final String OFICINA = "oficina";
	static final String VIAGEM = "viagem";
	static final String PRONTO = "pronto";

	/** A viagem de hoje em andamento com o ônibus (a mesma regra dos "em viagem agora" da 015b, RN-12). */
	record ViagemEmAndamento(UUID id, String numero, String codigo, String linha, String sentido,
			String saidaPrevista, String motorista) {
	}

	/**
	 * A linha da escala padrão em que o ônibus roda (RN-11). Com mais de uma, a de menor código.
	 * @param menorLinhaDoCliente e {@code maiorLinhaDoCliente}: os códigos das linhas do cliente, para a
	 *        opção do filtro Cliente / linha ("Mineração Pedra Alta (101–104)")
	 * @param idadeMaxima a idade máxima do veículo no contrato da linha (014a); nula sem exigência
	 * @param maisLinhas quantas outras linhas o ônibus tem na escala padrão
	 * @param nome o nome da linha ("Contagem (Cidade Industrial) → Ferrovale"), para a ficha (037b, RN-7)
	 * @param contratoId o contrato da linha, para as exigências da ficha (037b, RN-8)
	 */
	record LinhaPadrao(String codigo, UUID clienteId, String cliente, String menorLinhaDoCliente,
			String maiorLinhaDoCliente, Integer idadeMaxima, int maisLinhas, String nome, UUID contratoId) {
	}

	/** O documento que vence primeiro, ou o primeiro sem data (RN-13). */
	record ProximoVencimento(String tipo, LocalDate validade, SituacaoDoDocumento situacao, Long dias) {
	}

	/**
	 * @param documentos o pior documento: {@code vencido}, {@code sem_data}, {@code vencendo} ou
	 *        {@code em_dia}; nulo sem tipo de documento ativo
	 * @param viagemEmAndamento nula para quem não vê viagens (manutenção)
	 * @param linhaPadrao nula na reserva e para quem não vê linhas (manutenção, RN-18)
	 */
	record Extras(String situacao, ViagemEmAndamento viagemEmAndamento, LinhaPadrao linhaPadrao,
			ProximoVencimento proximoVencimento, String documentos, ManutencaoDaFrota.Resumo manutencao,
			boolean problemaEmAberto) {
	}

	/** Tudo o que a lista precisa, com a faixa de atenção da empresa (o "30" do filtro Documentos). */
	record Calculo(Map<UUID, DocumentosDosDonos.SituacaoDocumental> situacoes,
			Map<UUID, OnibusNaOficina.Passagem> naOficina, Map<UUID, ProximaPreventiva.Item> proximas,
			Map<UUID, ProblemasQueImpedemRodar.Problema> naoRodam, Map<UUID, Extras> extras, int atencaoDias) {
	}

	private static final ManutencaoDaFrota.Resumo SEM_MANUTENCAO = new ManutencaoDaFrota.Resumo(false, false, 0, 0);

	private final DocumentosDosDonos documentos;
	private final OnibusNaOficina oficina;
	private final ProximaPreventiva preventivas;
	private final ManutencaoDaFrota manutencao;
	private final ProblemasQueImpedemRodar problemas;
	private final ViagensDaEmpresa viagens;
	private final LinhasDaEmpresa linhas;
	private final ContratosDaEmpresa contratos;

	SituacaoDaLista(DocumentosDosDonos documentos, OnibusNaOficina oficina, ProximaPreventiva preventivas,
			ManutencaoDaFrota manutencao, ProblemasQueImpedemRodar problemas, ViagensDaEmpresa viagens,
			LinhasDaEmpresa linhas, ContratosDaEmpresa contratos) {
		this.documentos = documentos;
		this.oficina = oficina;
		this.preventivas = preventivas;
		this.manutencao = manutencao;
		this.problemas = problemas;
		this.viagens = viagens;
		this.linhas = linhas;
		this.contratos = contratos;
	}

	/**
	 * @param veLinhas falso para a manutenção, que não vê linhas, contratos nem viagens (RN-18): sem
	 *        linha padrão e sem os dados da viagem, mas com a mesma situação do dia
	 */
	Calculo calcular(List<Veiculo> frota, boolean veLinhas) {
		List<UUID> ids = frota.stream().map(Veiculo::getId).toList();
		LocalDate hoje = documentos.hoje();
		Map<UUID, DocumentosDosDonos.SituacaoDocumental> situacoes = documentos.situacoes(DonoTipo.VEICULO, ids, hoje);
		Map<UUID, List<DocumentosDosDonos.Linha>> docs = documentos.listarDeVarios(DonoTipo.VEICULO, ids);
		Map<UUID, OnibusNaOficina.Passagem> naOficina = oficina.agora();
		Map<UUID, ProximaPreventiva.Item> proximas = preventivas.daFrota();
		Map<UUID, ManutencaoDaFrota.Resumo> manutencoes = manutencao.resumo();
		Map<UUID, ProblemasQueImpedemRodar.Problema> naoRodam = problemas.veiculos();
		Set<UUID> comProblema = problemas.veiculosComProblemaEmAberto();
		Map<UUID, ViagemEmAndamento> emViagem = emAndamento(hoje);
		Map<UUID, LinhaPadrao> padrao = veLinhas ? linhasPadrao() : Map.of();

		Map<UUID, Extras> extras = new HashMap<>();
		for (Veiculo v : frota) {
			UUID id = v.getId();
			DocumentosDosDonos.SituacaoDocumental doc = situacoes.get(id);
			String situacao = situacao(v.isAtivo(), doc != null && doc.indisponivel(), naOficina.containsKey(id),
					naoRodam.containsKey(id), emViagem.containsKey(id));
			List<DocumentosDosDonos.Linha> doOnibus = docs.getOrDefault(id, List.of());
			extras.put(id, new Extras(situacao, veLinhas ? emViagem.get(id) : null, padrao.get(id),
					proximoVencimento(doOnibus), piorDocumento(doOnibus), manutencoes.getOrDefault(id, SEM_MANUTENCAO),
					comProblema.contains(id)));
		}
		return new Calculo(situacoes, naOficina, proximas, naoRodam, extras, documentos.faixas().atencaoDias());
	}

	/** RN-2: desativado → parado (documento) → na oficina → em viagem → pronto para rodar. */
	static String situacao(boolean ativo, boolean paradoPorDocumento, boolean naOficina, boolean problemaQueImpede,
			boolean emViagem) {
		if (!ativo) {
			return DESATIVADO;
		}
		if (paradoPorDocumento) {
			return PARADO;
		}
		if (naOficina || problemaQueImpede) {
			return OFICINA;
		}
		return emViagem ? VIAGEM : PRONTO;
	}

	/** RN-13: o primeiro sem data, se houver; senão, o de menos dias para vencer. Nulo sem tipo ativo. */
	static ProximoVencimento proximoVencimento(Collection<DocumentosDosDonos.Linha> linhas) {
		DocumentosDosDonos.Linha escolhida = linhas.stream()
			.filter(l -> l.situacao() == SituacaoDoDocumento.SEM_DATA)
			.findFirst()
			.orElseGet(() -> linhas.stream()
				.filter(l -> l.diasParaVencer() != null)
				.min(Comparator.comparingLong(DocumentosDosDonos.Linha::diasParaVencer))
				.orElse(null));
		return escolhida == null ? null
				: new ProximoVencimento(escolhida.tipo(), escolhida.validade(), escolhida.situacao(),
						escolhida.diasParaVencer());
	}

	/** RN-8: vencido > sem data > vencendo (crítico ou atenção) > em dia. Nulo sem tipo ativo. */
	static String piorDocumento(Collection<DocumentosDosDonos.Linha> linhas) {
		if (linhas.isEmpty()) {
			return null;
		}
		Set<SituacaoDoDocumento> tem = linhas.stream().map(DocumentosDosDonos.Linha::situacao).collect(Collectors.toSet());
		if (tem.contains(SituacaoDoDocumento.VENCIDO)) {
			return "vencido";
		}
		if (tem.contains(SituacaoDoDocumento.SEM_DATA)) {
			return "sem_data";
		}
		if (tem.contains(SituacaoDoDocumento.CRITICO) || tem.contains(SituacaoDoDocumento.ATENCAO)) {
			return "vencendo";
		}
		return "em_dia";
	}

	/** As viagens de hoje com status gravado {@code em_andamento}, pelo veículo. */
	private Map<UUID, ViagemEmAndamento> emAndamento(LocalDate hoje) {
		Map<UUID, ViagemEmAndamento> porVeiculo = new HashMap<>();
		viagens.doDia(hoje)
			.stream()
			.filter(v -> "em_andamento".equals(v.status()) && v.veiculoId() != null)
			.forEach(v -> porVeiculo.putIfAbsent(v.veiculoId(), new ViagemEmAndamento(v.id(), v.numero(),
					v.codigo(), v.linha(), v.sentido(), v.saidaPrevista(), v.motorista())));
		return porVeiculo;
	}

	/** RN-11: a linha de menor código da escala padrão de cada veículo, com o cliente e a idade máxima. */
	private Map<UUID, LinhaPadrao> linhasPadrao() {
		Map<UUID, List<LinhasDaEmpresa.Resumo>> porVeiculo = linhas.linhasDosVeiculos();
		if (porVeiculo.isEmpty()) {
			return Map.of();
		}
		Map<UUID, UUID> clienteDoContrato = contratos.listar()
			.stream()
			.collect(Collectors.toMap(ContratosDaEmpresa.Resumo::id, ContratosDaEmpresa.Resumo::clienteId));
		Map<UUID, Integer> idades = contratos.idadesMaximas();
		Map<UUID, List<String>> codigosDoCliente = new HashMap<>();
		for (LinhasDaEmpresa.Resumo l : linhas.listar(null)) {
			UUID cliente = clienteDoContrato.get(l.contratoId());
			if (cliente != null) {
				codigosDoCliente.computeIfAbsent(cliente, k -> new ArrayList<>()).add(l.codigo());
			}
		}
		Map<UUID, LinhaPadrao> padrao = new HashMap<>();
		porVeiculo.forEach((veiculo, doVeiculo) -> {
			LinhasDaEmpresa.Resumo primeira = doVeiculo.get(0);
			UUID cliente = clienteDoContrato.get(primeira.contratoId());
			List<String> codigos = codigosDoCliente.getOrDefault(cliente, List.of(primeira.codigo()));
			padrao.put(veiculo, new LinhaPadrao(primeira.codigo(), cliente, primeira.cliente(),
					codigos.stream().min(Comparator.naturalOrder()).orElse(primeira.codigo()),
					codigos.stream().max(Comparator.naturalOrder()).orElse(primeira.codigo()),
					idades.get(primeira.contratoId()), doVeiculo.size() - 1, primeira.nome(), primeira.contratoId()));
		});
		return padrao;
	}

}
