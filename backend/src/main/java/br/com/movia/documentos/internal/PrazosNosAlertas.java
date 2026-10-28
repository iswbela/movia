package br.com.movia.documentos.internal;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.documentos.FonteDeAlertas;
import br.com.movia.documentos.PrazosDosAlertas;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.empresas.Acesso;

/**
 * As linhas de Alertas que viram pendência de prazo (017b, RN-6), pelo mesmo {@link PainelDeAlertas} da
 * tela, do sino e do Início: o que a conferência abre é exatamente o que a tela mostra fora de
 * Planejamento. O cálculo vê todos os donos ({@link Acesso#completo()}): a conferência é da empresa, não de
 * uma pessoa. As fontes que não geram prazo (os avisos de problema) ficam de fora.
 */
@Component
class PrazosNosAlertas implements PrazosDosAlertas {

	private static final Set<SituacaoDoDocumento> NA_JANELA = Set.of(SituacaoDoDocumento.VENCIDO,
			SituacaoDoDocumento.CRITICO, SituacaoDoDocumento.ATENCAO);
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private final PainelDeAlertas painel;
	private final ServicoDeDocumentos documentos;

	PrazosNosAlertas(PainelDeAlertas painel, ServicoDeDocumentos documentos) {
		this.painel = painel;
		this.documentos = documentos;
	}

	@Override
	public LocalDate hoje() {
		return documentos.hoje();
	}

	@Override
	public List<Prazo> prazos(LocalDate hoje) {
		PainelDeAlertas.Painel p = painel.montar(Acesso.completo(), hoje);
		List<Prazo> prazos = new ArrayList<>();
		for (PainelDeAlertas.AlertaDoDono a : p.alertas()) {
			ServicoDeDocumentos.Alerta alerta = a.alerta();
			if (!NA_JANELA.contains(a.situacao()) || alerta.documentoId() == null) {
				continue;
			}
			prazos.add(new Prazo(DOCUMENTO, alerta.documentoId(), a.donoTipo(), a.donoId(), a.situacao(), a.texto(),
					AlertasNoInicio.textoDaSituacao(alerta.dias()), alerta.validade(), null, null, resumo(alerta)));
		}
		List<String> comPrazo = painel.fontes().stream().filter(FonteDeAlertas::geraPrazo).map(FonteDeAlertas::categoria)
			.toList();
		for (PainelDeAlertas.AlertaDeFonte a : p.outros()) {
			FonteDeAlertas.Alerta alerta = a.alerta();
			if (!comPrazo.contains(a.categoria()) || !NA_JANELA.contains(alerta.grupo()) || alerta.fonte() == null) {
				continue;
			}
			prazos.add(new Prazo(a.categoria(), alerta.fonte(), alerta.donoTipo(), alerta.donoId(), alerta.grupo(),
					alerta.texto(), alerta.prazo(), alerta.data(), alerta.complemento(), alerta.detalhe(),
					alerta.resumo()));
		}
		return List.copyOf(prazos);
	}

	@Override
	public Optional<Prazo> prazo(String categoria, UUID fonte, LocalDate hoje) {
		return prazos(hoje).stream().filter(p -> p.categoria().equals(categoria) && p.fonte().equals(fonte)).findFirst();
	}

	@Override
	public Saida saida(String categoria, UUID fonte, LocalDate hoje) {
		if (DOCUMENTO.equals(categoria)) {
			return documentos.saida(fonte);
		}
		return painel.fontes()
			.stream()
			.filter(f -> f.categoria().equals(categoria))
			.findFirst()
			.flatMap(f -> f.saida(fonte, hoje))
			.orElseGet(() -> new Saida(true, "A origem deste prazo não existe mais."));
	}

	/** "seguro APP/RC vence em 15/10/2026", "licença de fretamento venceu em 30/09/2026" (RN-19). */
	static String resumo(ServicoDeDocumentos.Alerta a) {
		return minusculo(a.tipo()) + (a.dias() < 0 ? " venceu em " : " vence em ") + DATA.format(a.validade());
	}

	/** "Seguro APP/RC" vira "seguro APP/RC"; siglas ("CNH", "CRLV") ficam como estão. */
	static String minusculo(String nome) {
		if (nome.length() > 1 && Character.isUpperCase(nome.charAt(1))) {
			return nome;
		}
		return nome.isEmpty() ? nome : Character.toLowerCase(nome.charAt(0)) + nome.substring(1);
	}

}
