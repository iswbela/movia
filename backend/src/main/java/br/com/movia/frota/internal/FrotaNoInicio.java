package br.com.movia.frota.internal;

import java.util.ArrayList;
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
 * A frota no Início (019a), e exemplo de contribuição (ADR-027):
 * <ul>
 * <li>bloco "Frota": "15 de 18 aptos", "2 na oficina" e "1 parado por documento", com link para as
 * listas. Apto = ônibus ativo sem documento obrigatório vencido e fora da oficina; desativados ficam
 * fora do total (RN-4 da 019a). Na oficina vem da manutenção ({@link OnibusNaOficina}, 024) e do problema
 * avisado que impede rodar ({@link ProblemasQueImpedemRodar}, 016b RN-13), contado uma vez; o ônibus
 * parado por documento e na oficina conta só como parado (RN-3 da 024);</li>
 * <li>um item "Bloqueante · documento" por ônibus parado, com "Ver documentos", o prefixo em negrito e o
 * assunto {@code veiculo-<id>} (o Início junta o conflito da escala do mesmo ônibus);</li>
 * <li>os ônibus ativos para os alertas de documento ({@link DonosComDocumentos}).</li>
 * </ul>
 */
@Component
class FrotaNoInicio implements ContribuicaoDoInicio, DonosComDocumentos {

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
		List<Veiculo> ativos = servico.listar().stream().filter(Veiculo::isAtivo).toList();
		Map<UUID, DocumentosDosDonos.SituacaoDocumental> situacoes = documentos.situacoes(DonoTipo.VEICULO,
				ativos.stream().map(Veiculo::getId).toList(), pedido.hoje());
		List<Item> itens = new ArrayList<>();
		for (Veiculo v : ativos) {
			DocumentosDosDonos.SituacaoDocumental s = situacoes.get(v.getId());
			if (s != null && s.indisponivel()) {
				itens.add(new Item("Bloqueante · documento",
						"Ônibus " + v.getPrefixo() + " está parado: " + TextosDosDocumentos.vencidos(s.vencidos()) + ".",
						Severidade.BLOQUEANTE, "Ver documentos", "/cadastros/onibus/" + v.getId() + "?aba=documentos",
						s.vencidos().getFirst().validade(), LugaresDoInicio.GESTAO, List.of(v.getPrefixo()),
						"veiculo-" + v.getId()));
			}
		}
		int parados = itens.size();
		Map<UUID, OnibusNaOficina.Passagem> naOficina = oficina.agora();
		Map<UUID, ProblemasQueImpedemRodar.Problema> naoRodam = problemas.veiculos();
		int soNaOficina = (int) ativos.stream()
			.filter(v -> naOficina.containsKey(v.getId()) || naoRodam.containsKey(v.getId()))
			.filter(v -> situacoes.get(v.getId()) == null || !situacoes.get(v.getId()).indisponivel())
			.count();
		int aptos = ativos.size() - parados - soNaOficina;
		Bloco frota = new Bloco(LugaresDoInicio.FROTA_E_MOTORISTAS, LugaresDoInicio.BLOCO_FROTA, null,
				new Numero(aptos, "de " + ativos.size() + (ativos.size() == 1 ? " apto" : " aptos"), Severidade.NEUTRO,
						"/cadastros/onibus"),
				List.of(new Numero(soNaOficina, "na oficina",
						soNaOficina > 0 ? Severidade.ATENCAO : Severidade.NEUTRO, "/manutencao?aba=os"),
						new Numero(parados, parados == 1 ? "parado por documento" : "parados por documento",
						parados > 0 ? Severidade.BLOQUEANTE : Severidade.NEUTRO, "/cadastros/onibus?situacao=parado")),
				List.of(), LugaresDoInicio.GESTAO);
		return new Contribuicao(List.of(frota), itens);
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
