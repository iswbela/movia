package br.com.movia.frota.internal;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.DonosComDocumentos;
import br.com.movia.documentos.TextosDosDocumentos;
import br.com.movia.empresas.Perfil;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.manutencao.OnibusNaOficina;
import br.com.movia.pendencias.ProblemasQueImpedemRodar;

/**
 * A frota no Início (019a; design Home v2, 031), e exemplo de contribuição (ADR-027):
 * <ul>
 * <li>cartão "Frota": "15 de 18 prontos" e "3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento
 * vencido)" (RN-8). Pronto = ônibus ativo sem documento obrigatório vencido, fora da oficina ({@link
 * OnibusNaOficina}, 024) e sem problema avisado que impede rodar ({@link ProblemasQueImpedemRodar}, 016b
 * RN-13); desativados ficam fora do total. Cada parado aparece uma vez, com o motivo de maior prioridade
 * (documento antes da oficina, 024 RN-3; oficina antes do aviso, 016b RN-13), na ordem oficina, documento e
 * aviso, cada grupo pelo prefixo. O cartão leva à Escala; para a manutenção, que não abre a Escala, à lista
 * de ônibus. O apoio do número é o trecho da linha-resumo do topo ("15 de 18 ônibus prontos", RN-4);</li>
 * <li>em "Agora na operação", o quadro "ônibus parados", com o mesmo número;</li>
 * <li>um item "Bloqueante · documento" por ônibus parado por documento, com "Ver documentos", o prefixo em
 * negrito, o resumo "1011 parado por documento" e o assunto {@code veiculo-<id>} (o Início junta o conflito
 * da escala do mesmo ônibus);</li>
 * <li>os ônibus ativos para os alertas de documento ({@link DonosComDocumentos}).</li>
 * </ul>
 */
@Component
class FrotaNoInicio implements ContribuicaoDoInicio, DonosComDocumentos {

	static final String ESCALA = "/escala";
	static final String LISTA = "/cadastros/onibus";

	private final ServicoDeOnibus servico;
	private final DocumentosDosDonos documentos;
	private final OnibusNaOficina oficina;
	private final ProblemasQueImpedemRodar problemas;

	FrotaNoInicio(ServicoDeOnibus servico, DocumentosDosDonos documentos, OnibusNaOficina oficina,
			ProblemasQueImpedemRodar problemas) {
		this.servico = servico;
		this.documentos = documentos;
		this.oficina = oficina;
		this.problemas = problemas;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		List<Veiculo> ativos = servico.listar()
			.stream()
			.filter(Veiculo::isAtivo)
			.sorted(Comparator.comparing(Veiculo::getPrefixo))
			.toList();
		Map<UUID, DocumentosDosDonos.SituacaoDocumental> situacoes = documentos.situacoes(DonoTipo.VEICULO,
				ativos.stream().map(Veiculo::getId).toList(), pedido.hoje());
		Map<UUID, OnibusNaOficina.Passagem> naOficina = oficina.agora();
		Map<UUID, ProblemasQueImpedemRodar.Problema> naoRodam = problemas.veiculos();

		List<Item> itens = new ArrayList<>();
		List<String> daOficina = new ArrayList<>();
		List<String> porDocumento = new ArrayList<>();
		List<String> porAviso = new ArrayList<>();
		for (Veiculo v : ativos) {
			DocumentosDosDonos.SituacaoDocumental s = situacoes.get(v.getId());
			if (s != null && s.indisponivel()) {
				itens.add(new Item("Bloqueante · documento",
						"Ônibus " + v.getPrefixo() + " está parado: "
								+ TextosDosDocumentos.vencidos(s.vencidos(), pedido.foraDoSistema()) + ".",
						Severidade.BLOQUEANTE, "Ver documentos", "/cadastros/onibus/" + v.getId() + "?aba=documentos",
						s.vencidos().getFirst().validade(), LugaresDoInicio.GESTAO, List.of(v.getPrefixo()),
						"veiculo-" + v.getId(), v.getPrefixo() + " parado por documento"));
				porDocumento.add(v.getPrefixo() + " (documento vencido)");
			}
			else if (naOficina.containsKey(v.getId())) {
				String motivo = "preventiva".equals(naOficina.get(v.getId()).tipo()) ? "revisão" : "oficina";
				daOficina.add(v.getPrefixo() + " (" + motivo + ")");
			}
			else if (naoRodam.containsKey(v.getId())) {
				porAviso.add(v.getPrefixo() + " (não roda)");
			}
		}
		List<String> parados = new ArrayList<>(daOficina);
		parados.addAll(porDocumento);
		parados.addAll(porAviso);
		int quantos = parados.size();
		int prontos = ativos.size() - quantos;

		Numero descricao = quantos == 0 ? new Numero(0, "Nenhum parado", Severidade.NEUTRO, null, "")
				: new Numero(quantos, (quantos == 1 ? "parado: " : "parados: ") + String.join(", ", parados),
						Severidade.BLOQUEANTE, null);
		Bloco frota = new Bloco(LugaresDoInicio.FROTA, LugaresDoInicio.BLOCO_FROTA, null,
				new Numero(prontos, "de " + ativos.size() + (ativos.size() == 1 ? " pronto" : " prontos"),
						Severidade.NEUTRO, pedido.perfil() == Perfil.MANUTENCAO ? LISTA : ESCALA, null,
						new Numero(prontos, "de " + ativos.size() + " ônibus prontos",
								Severidade.NEUTRO, null)),
				List.of(descricao), List.of(), LugaresDoInicio.GESTAO);
		Bloco paradosAgora = new Bloco(LugaresDoInicio.AGORA_NA_OPERACAO, LugaresDoInicio.BLOCO_PARADOS, null,
				new Numero(quantos, quantos == 1 ? "ônibus parado" : "ônibus parados", Severidade.BLOQUEANTE, null),
				List.of(), List.of(), LugaresDoInicio.GESTAO);
		return new Contribuicao(List.of(frota, paradosAgora), itens);
	}

	@Override
	public DonoTipo donoTipo() {
		return DonoTipo.VEICULO;
	}

	@Override
	public Map<UUID, String> ativos() {
		Map<UUID, String> ativos = new LinkedHashMap<>();
		servico.listar()
			.stream()
			.filter(Veiculo::isAtivo)
			.forEach(v -> ativos.put(v.getId(), nomeDoTipo(v.getTipo()) + " " + v.getPrefixo()));
		return ativos;
	}

	/** "ônibus 1011", "micro 1014", "van 1018" nos textos dos alertas (016a). */
	static String nomeDoTipo(String tipo) {
		return "onibus".equals(tipo) ? "ônibus" : tipo;
	}

	@Override
	public Set<Perfil> perfis() {
		return LugaresDoInicio.GESTAO;
	}

}
