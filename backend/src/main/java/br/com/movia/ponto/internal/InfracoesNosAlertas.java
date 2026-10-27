package br.com.movia.ponto.internal;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.FonteDeAlertas;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.empresas.Perfil;

/**
 * As infrações da jornada dos últimos 7 dias na tela de Alertas, no sino e no cartão do Início (demanda 047c, RN-6),
 * com o chip "jornada" do design, no grupo Atenção, depois dos documentos, das preventivas e dos avisos. Calculadas na
 * leitura, com as batidas válidas: o ajuste (047b) que desfaz a infração a tira daqui. Não abrem pendência de prazo
 * (sem tratativa): a linha leva ao espelho no dia. Só quem vê o Ponto as vê (047a, RN-8): o tráfego e a manutenção
 * não.
 */
@Component
@Order(FonteDeAlertas.ORDEM_JORNADA)
class InfracoesNosAlertas implements FonteDeAlertas {

	/** Hoje e os 6 dias antes. */
	static final int DIAS = 7;
	static final String PRAZO = "Infração de jornada";
	private static final Set<Perfil> VEEM = Set.of(Perfil.ADMINISTRADOR, Perfil.ADMINISTRATIVO, Perfil.DIRETOR);
	private static final DateTimeFormatter DIA_MES = DateTimeFormatter.ofPattern("dd/MM");

	/**
	 * O que a linha precisa para "Ver espelho" ({@code /ponto/<motorista>?mes=2026-09&dia=2026-09-30}) e a frase com
	 * os números (RN-7).
	 */
	record DetalheDaInfracao(UUID motorista, String mes, LocalDate dia, String tipo, String frase) {
	}

	private final ServicoDoPonto servico;

	InfracoesNosAlertas(ServicoDoPonto servico) {
		this.servico = servico;
	}

	@Override
	public String categoria() {
		return "jornada";
	}

	/** Sem o perfil, as que a gestão que vê o Ponto vê. */
	@Override
	public List<Alerta> alertas(LocalDate hoje) {
		return alertas(Perfil.DIRETOR, hoje);
	}

	@Override
	public List<Alerta> alertas(Perfil perfil, LocalDate hoje) {
		if (!VEEM.contains(perfil)) {
			return List.of();
		}
		return servico.infracoes(hoje.minusDays(DIAS - 1L), hoje).stream().map(InfracoesNosAlertas::alerta).toList();
	}

	/** "Descanso curto em 30/09 — Paulo Barbosa", com "Infração de jornada" e o dia embaixo. */
	static Alerta alerta(ServicoDoPonto.InfracaoRecente i) {
		return new Alerta(SituacaoDoDocumento.ATENCAO, i.selo() + " em " + DIA_MES.format(i.dia()) + " — " + i.nome(),
				PRAZO, i.dia(), null, DonoTipo.MOTORISTA, i.motorista(),
				new DetalheDaInfracao(i.motorista(), i.dia().toString().substring(0, 7), i.dia(), i.tipo(), i.frase()));
	}

}
