package br.com.movia.escala.internal;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.linhas.AvisosDaEscalaPadrao;
import br.com.movia.viagens.DisponibilidadeParaViagens;
import br.com.movia.viagens.DisponibilidadeParaViagens.Grupo;
import br.com.movia.viagens.DisponibilidadeParaViagens.Horario;
import br.com.movia.viagens.DisponibilidadeParaViagens.Opcao;

/**
 * O impedimento de hoje de cada ônibus e motorista, para o aviso na escolha da escala padrão da linha (014d,
 * RN-9). Usa a mesma regra de quem está livre para uma viagem (018d): documento vencido, oficina, problema
 * que impede rodar, "pode dirigir" e ausência. O horário vazio (00:00 a 00:00) não cruza viagem nenhuma, então
 * a ocupação do dia não entra: só o impedimento. Roda na transação de quem chama (RLS).
 */
@Component
class AvisosNaEscalaPadrao implements AvisosDaEscalaPadrao {

	private final DisponibilidadeNaEscala disponibilidade;

	AvisosNaEscalaPadrao(DisponibilidadeNaEscala disponibilidade) {
		this.disponibilidade = disponibilidade;
	}

	@Override
	public Map<UUID, String> veiculos(LocalDate dia) {
		return impedidos(disponibilidade.veiculos(semHorario(dia)));
	}

	@Override
	public Map<UUID, String> motoristas(LocalDate dia) {
		return impedidos(disponibilidade.motoristas(semHorario(dia)));
	}

	private static Horario semHorario(LocalDate dia) {
		return new Horario(null, dia, "00:00", "00:00", null, null, null);
	}

	private static Map<UUID, String> impedidos(List<Opcao> opcoes) {
		Map<UUID, String> mapa = new LinkedHashMap<>();
		for (Opcao o : opcoes) {
			if (o.ativo() && o.grupo() == Grupo.INDISPONIVEL && o.motivo() != null) {
				mapa.put(o.id(), o.motivo());
			}
		}
		return mapa;
	}

}
