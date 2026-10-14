package br.com.movia.escala.internal;

import java.time.LocalDate;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.escala.VeiculosIndisponiveis;

/** Veículo com documento obrigatório vencido no dia: "Parado (documento)" (011a; 015a, RN-2). */
@Component
@Order(1)
class ParadoPorDocumento implements VeiculosIndisponiveis {

	static final Motivo PARADO = new Motivo("parado_documento", "Parado (documento)",
			"está parado (documento vencido)", "está parada (documento vencido)", "parado por documento",
			"parada por documento");

	private final DocumentosDosDonos documentos;

	ParadoPorDocumento(DocumentosDosDonos documentos) {
		this.documentos = documentos;
	}

	@Override
	public Map<UUID, Motivo> naData(Collection<UUID> veiculos, LocalDate dia) {
		Map<UUID, Motivo> parados = new LinkedHashMap<>();
		if (veiculos.isEmpty()) {
			return parados;
		}
		documentos.situacoes(DonoTipo.VEICULO, veiculos, dia).forEach((veiculo, situacao) -> {
			if (situacao.indisponivel()) {
				parados.put(veiculo, PARADO);
			}
		});
		return parados;
	}

}
