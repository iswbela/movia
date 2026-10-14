package br.com.movia.escala.internal;

import java.time.LocalDate;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import br.com.movia.escala.VeiculosIndisponiveis;
import br.com.movia.manutencao.OnibusNaOficina;

/**
 * Ônibus "Na oficina" (024, RN-3; 015a, RN-2), pela consulta pública da Manutenção. A oficina é a de
 * agora: a Manutenção não sabe quando o ônibus sai, então o mesmo vale para o dia da escala.
 */
@Component
@Order(2)
class NaOficina implements VeiculosIndisponiveis {

	static final Motivo NA_OFICINA = new Motivo("na_oficina", "Na oficina", "está na oficina", "está na oficina",
			"na oficina", "na oficina");

	private final OnibusNaOficina oficina;

	NaOficina(OnibusNaOficina oficina) {
		this.oficina = oficina;
	}

	@Override
	public Map<UUID, Motivo> naData(Collection<UUID> veiculos, LocalDate dia) {
		Map<UUID, Motivo> naOficina = new LinkedHashMap<>();
		if (veiculos.isEmpty()) {
			return naOficina;
		}
		Set<UUID> agora = oficina.agora().keySet();
		veiculos.stream().filter(agora::contains).forEach(v -> naOficina.put(v, NA_OFICINA));
		return naOficina;
	}

}
