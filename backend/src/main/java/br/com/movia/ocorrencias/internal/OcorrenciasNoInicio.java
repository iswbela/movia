package br.com.movia.ocorrencias.internal;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.ocorrencias.OcorrenciasDaEmpresa.Resumo;

/**
 * As ocorrências no Início (023; Home v2, 031): um item "Quebra · em tratamento" em "Precisa de você agora"
 * por quebra ou acidente não resolvido [HIPÓTESE], com "Ver ocorrência", o prefixo em negrito e o resumo
 * ("1009 quebrou", "acidente com o 1009"). Para a manutenção, só o que ela vê (RN-4). O bloco "Ocorrências
 * abertas" saiu do Início com a 031: a lista fica em Ocorrências.
 *
 * <p>No "Diário de hoje" (031b, RN-2), as registradas hoje que o perfil vê, pela data e hora, sem a descrição:
 * a quebra ou o acidente ("<b>Ônibus 1009</b> quebrou na linha 302", selo "Problema" ou "Resolvido") e as
 * outras ("<b>Passageiro</b> ocorrência registrada na linha 201", "Registrado", "Em andamento" ou
 * "Resolvido"). O status é o do aviso ligado (016c). A ocorrência de atraso tem o assunto da viagem, para não
 * repetir o atraso que a viagem já pôs no diário; as outras, o da ocorrência, para o aviso ligado não repetir
 * a quebra.
 */
@Component
class OcorrenciasNoInicio implements ContribuicaoDoInicio {

	private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM");

	private final ServicoDeOcorrencias servico;

	OcorrenciasNoInicio(ServicoDeOcorrencias servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		List<Resumo> abertas = servico.listar(pedido.perfil(), null)
			.stream()
			.filter(o -> !"resolvida".equals(o.status()))
			.toList();
		// 016c, RN-15: a ocorrência ligada a um aviso não gera item próprio; o item vem do aviso.
		java.util.Set<java.util.UUID> comAviso = servico.comAviso();
		List<Item> itens = new ArrayList<>();
		for (Resumo o : abertas) {
			if (("quebra".equals(o.tipo()) || "acidente".equals(o.tipo())) && !comAviso.contains(o.id())) {
				itens.add(new Item(rotulo(o), texto(o, pedido.hoje()), Severidade.CRITICO, "Ver ocorrência",
						"/ocorrencias/" + o.id(), o.data(), LugaresDoInicio.GESTAO,
						o.veiculo() == null ? List.of() : List.of(o.veiculo()), null, resumo(o.tipo(), o.veiculo())));
			}
		}
		List<Fato> diario = servico.doDia(pedido.perfil(), pedido.hoje()).stream().map(OcorrenciasNoInicio::fato).toList();
		return new Contribuicao(List.of(), itens, diario);
	}

	/** A ocorrência no "Diário de hoje" (031b, RN-2). */
	static Fato fato(Resumo o) {
		LocalDateTime quando = o.data().atTime(LocalTime.parse(o.hora()));
		String naLinha = o.linha() == null ? "" : " na linha " + o.linha();
		if ("quebra".equals(o.tipo()) || "acidente".equals(o.tipo())) {
			boolean quebra = "quebra".equals(o.tipo());
			String destaque = o.veiculo() != null ? "Ônibus " + o.veiculo() : quebra ? "Quebra" : "Acidente";
			String texto = (quebra ? "quebrou" : "se envolveu num acidente") + naLinha;
			boolean resolvida = "resolvida".equals(o.status());
			return new Fato(TipoDoFato.QUEBRA, quando, destaque, texto, resolvida ? "Resolvido" : "Problema",
					resolvida ? Severidade.POSITIVO : Severidade.BLOQUEANTE, LugaresDoInicio.GESTAO,
					Fato.daOcorrencia(o.id()));
		}
		String selo = switch (o.status()) {
			case "resolvida" -> "Resolvido";
			case "em_tratamento" -> "Em andamento";
			default -> "Registrado";
		};
		Severidade cor = switch (o.status()) {
			case "resolvida" -> Severidade.POSITIVO;
			case "em_tratamento" -> Severidade.INFORMATIVO;
			default -> Severidade.NEUTRO;
		};
		String assunto = "atraso".equals(o.tipo()) && o.viagemId() != null ? Fato.daViagem(o.viagemId())
				: Fato.daOcorrencia(o.id());
		return new Fato(TipoDoFato.OCORRENCIA, quando, nomeDoTipo(o.tipo()), "ocorrência registrada" + naLinha, selo,
				cor, LugaresDoInicio.GESTAO, assunto);
	}

	/** "Passageiro", "Avaria", "Objeto esquecido", "Atraso". */
	static String nomeDoTipo(String tipo) {
		return switch (tipo) {
			case "passageiro" -> "Passageiro";
			case "avaria" -> "Avaria";
			case "objeto_esquecido" -> "Objeto esquecido";
			case "atraso" -> "Atraso";
			case "quebra" -> "Quebra";
			case "acidente" -> "Acidente";
			default -> tipo;
		};
	}

	/**
	 * O resumo do item (031, RN-6): "1009 quebrou" ou "acidente com o 1009"; sem veículo, "ônibus quebrou" ou
	 * "acidente sem ônibus informado". O aviso ligado à ocorrência (016c, pendências) escreve igual.
	 */
	static String resumo(String tipo, String veiculo) {
		if ("quebra".equals(tipo)) {
			return (veiculo != null ? veiculo : "ônibus") + " quebrou";
		}
		return veiculo != null ? "acidente com o " + veiculo : "acidente sem ônibus informado";
	}

	/** "Quebra · em tratamento", "Acidente · aberta". */
	private static String rotulo(Resumo o) {
		String tipo = "quebra".equals(o.tipo()) ? "Quebra" : "Acidente";
		return tipo + " · " + ("em_tratamento".equals(o.status()) ? "em tratamento" : "aberta");
	}

	/**
	 * "Ônibus 1009 quebrou na linha 302 às 05:28." [HIPÓTESE: o resumo do design sai de texto livre]. Sem
	 * linha, sem o trecho "na linha"; de outro dia, com a data ("em 05/10 às 22:41").
	 */
	static String texto(Resumo o, LocalDate hoje) {
		StringBuilder t = new StringBuilder();
		t.append(o.veiculo() != null ? "Ônibus " + o.veiculo() : "Um ônibus");
		t.append("quebra".equals(o.tipo()) ? " quebrou" : " se envolveu num acidente");
		if (o.linha() != null) {
			t.append(" na linha ").append(o.linha());
		}
		if (!o.data().equals(hoje)) {
			t.append(" em ").append(o.data().format(DIA));
		}
		return t.append(" às ").append(o.hora()).append('.').toString();
	}

}
