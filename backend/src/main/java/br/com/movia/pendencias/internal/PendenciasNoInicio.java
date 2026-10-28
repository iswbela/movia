package br.com.movia.pendencias.internal;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

import org.springframework.stereotype.Component;

import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.inicio.LugaresDoInicio;
import br.com.movia.pendencias.AvisosDeProblema.Conserto;
import br.com.movia.pendencias.internal.ServicoDePendencias.OcorrenciaLigada;
import br.com.movia.pendencias.internal.ServicoDePendencias.Pendencia;

/**
 * As pendências abertas no Início (016b, RN-14; ADR-027): um item em "Precisa de você agora" por
 * pendência que o perfil vê, laranja ({@code CRITICO}) quando impede rodar e amarelo ({@code ATENCAO})
 * quando roda, com "Ver o aviso". Sem assunto: não se junta ao conflito da escala do mesmo ônibus. Nenhum
 * bloco novo nos cartões.
 *
 * <p>016c, RN-15: o aviso ligado a uma quebra ou a um acidente (023) usa o rótulo e a frase da ocorrência
 * ("Quebra · em tratamento", "Ônibus 1009 quebrou na linha 302 às 05:28."), sempre laranja; a ocorrência
 * ligada não gera item próprio, então a quebra aparece uma vez só. Com a OS ligada, a frase ganha
 * "Conserto: OS-0241, em diagnóstico." e a ação passa a "Ver ordem de serviço".
 *
 * <p>031, RN-6: o resumo é "{prefixo} {frase da categoria}" ("1014 com pneu furado") ou "{nome} {frase}"
 * ("Thiago Santos faltou"); do aviso ligado à ocorrência, o da ocorrência ("1009 quebrou").
 *
 * <p>No "Diário de hoje" (031b, RN-2), cada problema avisado hoje, pela hora do aviso: "<b>Micro 1014</b> pneu
 * furado, não roda" ou "<b>Thiago Santos</b> faltou", sem a observação, com o selo do status ("Problema",
 * "Em andamento", "Resolvido" ou "Cancelado"). O de motorista não vai para a manutenção (RN-15). O aviso
 * ligado a uma ocorrência tem o assunto dela, para a quebra não aparecer duas vezes.
 */
@Component
class PendenciasNoInicio implements ContribuicaoDoInicio {

	static final String ACAO = "Ver o aviso";
	static final String VER_OS = "Ver ordem de serviço";
	private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private final ServicoDePendencias servico;

	PendenciasNoInicio(ServicoDePendencias servico) {
		this.servico = servico;
	}

	@Override
	public Contribuicao contribuir(PedidoDoInicio pedido) {
		if (!LugaresDoInicio.ve(LugaresDoInicio.GESTAO, pedido.acesso())) {
			return Contribuicao.VAZIA;
		}
		List<Item> itens = servico.abertas(pedido.acesso()).stream().map(p -> item(p, pedido.hoje())).toList();
		List<Fato> diario = servico.avisadasNoDia(pedido.acesso(), pedido.hoje())
			.stream()
			.map(PendenciasNoInicio::fato)
			.toList();
		return new Contribuicao(List.of(), itens, diario);
	}

	/**
	 * O aviso no "Diário de hoje" (031b, RN-2): o alvo em negrito ("Micro 1014", "Thiago Santos") e a categoria
	 * em minúsculas; no ônibus, com "não roda" ou "roda"; no motorista, a frase dele ("faltou").
	 */
	static Fato fato(Pendencia p) {
		Categoria c = Categoria.doCodigo(p.categoria()).orElseThrow();
		String destaque;
		String texto;
		if (p.alvo().motorista()) {
			destaque = p.alvo().rotulo();
			texto = c.fraseDoMotorista;
		}
		else {
			destaque = p.alvo().rotulo().substring(0, 1).toUpperCase() + p.alvo().rotulo().substring(1);
			texto = c.minusculo + (p.impedeRodar() ? ", não roda" : ", roda");
		}
		String selo;
		Severidade cor;
		switch (p.status()) {
			case "em_andamento" -> {
				selo = "Em andamento";
				cor = Severidade.INFORMATIVO;
			}
			case "resolvida" -> {
				selo = "Resolvido";
				cor = Severidade.POSITIVO;
			}
			case "cancelada" -> {
				selo = "Cancelado";
				cor = Severidade.NEUTRO;
			}
			default -> {
				selo = "Problema";
				cor = Severidade.BLOQUEANTE;
			}
		}
		return new Fato(TipoDoFato.AVISO, LocalDateTime.ofInstant(p.avisadaEm(), ServicoDePendencias.FUSO), destaque,
				texto, selo, cor, p.alvo().motorista() ? LugaresDoInicio.SEM_MANUTENCAO : LugaresDoInicio.GESTAO,
				p.ocorrencia() == null ? null : Fato.daOcorrencia(p.ocorrencia().id()));
	}

	private Item item(Pendencia p, LocalDate hoje) {
		Categoria c = Categoria.doCodigo(p.categoria()).orElseThrow();
		OcorrenciaLigada oc = p.ocorrencia();
		boolean daOcorrencia = oc != null && ("quebra".equals(oc.tipo()) || "acidente".equals(oc.tipo()));
		String rotulo;
		String texto;
		String destaque;
		String resumo;
		Severidade severidade;
		LocalDateTime desde;
		if (daOcorrencia) {
			rotulo = rotuloDaOcorrencia(oc, p.status());
			texto = textoDaOcorrencia(oc, hoje);
			destaque = oc.prefixo() != null ? oc.prefixo() : p.alvo().prefixo();
			resumo = resumoDaOcorrencia(oc.tipo(), destaque);
			severidade = Severidade.CRITICO;
			desde = LocalDateTime.ofInstant(oc.dataHora(), ServicoDePendencias.FUSO);
		}
		else {
			rotulo = "Problema · " + c.minusculo;
			if (p.alvo().motorista()) {
				destaque = p.alvo().rotulo();
				String dirige = c == Categoria.MOTORISTA_FALTOU ? "" : p.impedeRodar() ? ", não vai dirigir" : ", pode dirigir";
				texto = p.alvo().rotulo() + " " + c.fraseDoMotorista + dirige + ".";
				resumo = p.alvo().rotulo() + " " + c.fraseDoMotorista;
			}
			else {
				destaque = p.alvo().prefixo();
				String tipo = p.alvo().rotulo().substring(0, 1).toUpperCase() + p.alvo().rotulo().substring(1);
				texto = tipo + " " + c.fraseDoVeiculo + (p.impedeRodar() ? ", não roda." : ", roda.");
				resumo = p.alvo().prefixo() + " " + c.fraseDoVeiculo;
			}
			texto += " Quem cuida: " + p.responsavel().rotulo() + servico.ate(p.prazo()) + ".";
			severidade = p.impedeRodar() ? Severidade.CRITICO : Severidade.ATENCAO;
			desde = LocalDateTime.ofInstant(p.avisadaEm(), ServicoDePendencias.FUSO);
		}
		Conserto os = p.os();
		String acao = ACAO;
		String rota = "/pendencias/" + p.id();
		if (os != null) {
			texto += " Conserto: " + os.numero() + ", " + nomeDoStatusDaOs(os.status()) + ".";
			acao = VER_OS;
			rota = "/manutencao/os/" + os.id();
		}
		return new Item(rotulo, texto, severidade, acao, rota, desde,
				p.alvo().motorista() ? LugaresDoInicio.SEM_MANUTENCAO : LugaresDoInicio.GESTAO,
				destaque == null ? List.of() : List.of(destaque), null, null, resumo);
	}

	/**
	 * O resumo do aviso ligado à ocorrência (031, RN-6), o mesmo das ocorrências: "1009 quebrou", "acidente com
	 * o 1009"; sem veículo, "ônibus quebrou" ou "acidente sem ônibus informado".
	 */
	static String resumoDaOcorrencia(String tipo, String prefixo) {
		if ("quebra".equals(tipo)) {
			return (prefixo != null ? prefixo : "ônibus") + " quebrou";
		}
		return prefixo != null ? "acidente com o " + prefixo : "acidente sem ônibus informado";
	}

	/** "Quebra · em tratamento", "Acidente · aberta" (023), com o status do aviso (RN-13). */
	static String rotuloDaOcorrencia(OcorrenciaLigada oc, String status) {
		String tipo = "quebra".equals(oc.tipo()) ? "Quebra" : "Acidente";
		return tipo + " · " + ("em_andamento".equals(status) ? "em tratamento" : "aberta");
	}

	/**
	 * A frase da ocorrência (023, a mesma do {@code OcorrenciasNoInicio}): "Ônibus 1009 quebrou na linha 302
	 * às 05:28."; sem linha, sem o trecho "na linha"; de outro dia, com a data ("em 05/10 às 22:41").
	 */
	static String textoDaOcorrencia(OcorrenciaLigada oc, LocalDate hoje) {
		LocalDateTime quando = LocalDateTime.ofInstant(oc.dataHora(), ServicoDePendencias.FUSO);
		StringBuilder t = new StringBuilder();
		t.append(oc.prefixo() != null ? "Ônibus " + oc.prefixo() : "Um ônibus");
		t.append("quebra".equals(oc.tipo()) ? " quebrou" : " se envolveu num acidente");
		if (oc.linha() != null) {
			t.append(" na linha ").append(oc.linha());
		}
		if (!quando.toLocalDate().equals(hoje)) {
			t.append(" em ").append(quando.format(DIA));
		}
		return t.append(" às ").append(quando.format(HORA)).append('.').toString();
	}

	/** "em diagnóstico", "aguardando peça" (024), no meio da frase. */
	static String nomeDoStatusDaOs(String status) {
		return switch (status) {
			case "aberta" -> "aberta";
			case "em_diagnostico" -> "em diagnóstico";
			case "aguardando_peca" -> "aguardando peça";
			case "em_execucao" -> "em execução";
			case "concluida" -> "concluída";
			case "cancelada" -> "cancelada";
			default -> status;
		};
	}

}
