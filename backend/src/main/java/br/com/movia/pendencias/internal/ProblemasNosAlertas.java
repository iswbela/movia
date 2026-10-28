package br.com.movia.pendencias.internal;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.FonteDeAlertas;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.empresas.Acesso;
import br.com.movia.pendencias.internal.ServicoDePendencias.Pendencia;

/**
 * Os avisos abertos na tela de Alertas, no sino e no cartão do Início (016c, RN-16), com o chip
 * "problema": o que impede rodar em Vencido, o que roda em Atenção, do mais antigo para o mais novo,
 * depois dos documentos e das preventivas. A manutenção só vê os avisos de ônibus (016b, RN-15).
 */
@Component
@Order(FonteDeAlertas.ORDEM_PROBLEMAS)
class ProblemasNosAlertas implements FonteDeAlertas {

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	/** O que a linha precisa para o link "Ver o aviso" ({@code /pendencias/<id>}). */
	record DetalheDoAviso(UUID pendencia) {
	}

	private final ServicoDePendencias servico;

	ProblemasNosAlertas(ServicoDePendencias servico) {
		this.servico = servico;
	}

	@Override
	public String categoria() {
		return "problema";
	}

	/** Sem o perfil, os avisos que a gestão inteira vê (os de ônibus e os de motorista). */
	@Override
	public List<Alerta> alertas(LocalDate hoje) {
		return alertas(Acesso.completo(), hoje);
	}

	@Override
	public List<Alerta> alertas(Acesso acesso, LocalDate hoje) {
		return servico.abertas(acesso).stream().map(p -> alerta(p, hoje)).toList();
	}

	/**
	 * "Quebrou / não liga — ônibus 1009", "Em andamento · Júlio Ramos (tráfego)" e "avisado às 05:29" (hoje)
	 * ou "avisado em 05/10/2026".
	 */
	static Alerta alerta(Pendencia p, LocalDate hoje) {
		LocalDateTime avisada = LocalDateTime.ofInstant(p.avisadaEm(), ServicoDePendencias.FUSO);
		String quando = avisada.toLocalDate().equals(hoje) ? "avisado às " + avisada.format(HORA)
				: "avisado em " + avisada.format(DATA);
		String situacao = ServicoDePendencias.nomeDoStatus(p.status()) + " · "
				+ Papel.comPerfil(p.responsavel().papel(), p.responsavel().pessoa());
		return new Alerta(p.impedeRodar() ? SituacaoDoDocumento.VENCIDO : SituacaoDoDocumento.ATENCAO,
				p.nomeDaCategoria() + " — " + p.alvo().rotulo(), situacao, null, quando,
				p.alvo().motorista() ? DonoTipo.MOTORISTA : DonoTipo.VEICULO, p.alvo().id(),
				new DetalheDoAviso(p.id()));
	}

}
