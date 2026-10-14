package br.com.movia.manutencao.internal;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

import br.com.movia.manutencao.LimitesDaPreventiva;

/**
 * Próximo, "faltam" e situação de um item do plano preventivo, calculados na leitura (demanda 024,
 * RN-2): vencida se faltam menos de 0 km ou 0 dias; próxima se faltam até 1.000 km ou 15 dias; senão
 * em dia. Com km e dias, vale a pior das duas. Os limites (1.000 km e 15 dias) são da empresa desde a
 * demanda 035 ({@link br.com.movia.manutencao.LimitesDaPreventiva}).
 */
final class RegrasDoPlano {

	/** [HIPÓTESE] da 024 (RN-2): o padrão sem limites gravados. */
	static final int LIMITE_KM = LimitesDaPreventiva.KM_PADRAO;
	/** [HIPÓTESE] da 024 (RN-2): o padrão sem limites gravados. */
	static final int LIMITE_DIAS = LimitesDaPreventiva.DIAS_PADRAO;

	/** Do pior para o melhor: a ordem da tabela (RN-2 e CA-3). */
	enum Situacao {

		VENCIDA("vencida"), PROXIMA("proxima"), EM_DIA("em_dia");

		final String codigo;

		Situacao(String codigo) {
			this.codigo = codigo;
		}

	}

	/**
	 * @param medida {@code km} ou {@code dias}: a que decide a situação (a pior; empate fica com km).
	 *        Nula quando nenhuma das duas dá para calcular (ônibus sem km atual e item só por km)
	 * @param progresso quanto do intervalo da medida já passou, de 0 a 100
	 */
	record Calculo(Integer proximoKm, LocalDate proximaData, Integer faltamKm, Integer faltamDias, Situacao situacao,
			String medida, int progresso) {
	}

	private RegrasDoPlano() {
	}

	static Calculo calcular(Integer intervaloKm, Integer intervaloDias, Integer ultimoKm, LocalDate ultimaData,
			Integer kmAtual, LocalDate hoje) {
		return calcular(intervaloKm, intervaloDias, ultimoKm, ultimaData, kmAtual, hoje, LIMITE_KM, LIMITE_DIAS);
	}

	/** Com os limites da "próxima" da empresa (demanda 035, RN-9). */
	static Calculo calcular(Integer intervaloKm, Integer intervaloDias, Integer ultimoKm, LocalDate ultimaData,
			Integer kmAtual, LocalDate hoje, int limiteKm, int limiteDias) {
		Integer proximoKm = intervaloKm != null && ultimoKm != null ? ultimoKm + intervaloKm : null;
		LocalDate proximaData = intervaloDias != null && ultimaData != null ? ultimaData.plusDays(intervaloDias) : null;
		Integer faltamKm = proximoKm != null && kmAtual != null ? proximoKm - kmAtual : null;
		Integer faltamDias = proximaData != null ? (int) ChronoUnit.DAYS.between(hoje, proximaData) : null;
		Situacao porKm = faltamKm == null ? null : situacao(faltamKm, limiteKm);
		Situacao porDias = faltamDias == null ? null : situacao(faltamDias, limiteDias);
		if (porKm == null && porDias == null) {
			return new Calculo(proximoKm, proximaData, null, faltamDias, null, null, 0);
		}
		boolean peloKm = porKm != null && (porDias == null || porKm.ordinal() <= porDias.ordinal());
		return peloKm
				? new Calculo(proximoKm, proximaData, faltamKm, faltamDias, porKm, "km", progresso(intervaloKm, faltamKm))
				: new Calculo(proximoKm, proximaData, faltamKm, faltamDias, porDias, "dias",
						progresso(intervaloDias, faltamDias));
	}

	private static Situacao situacao(int faltam, int limite) {
		if (faltam < 0) {
			return Situacao.VENCIDA;
		}
		return faltam <= limite ? Situacao.PROXIMA : Situacao.EM_DIA;
	}

	private static int progresso(int intervalo, int faltam) {
		long passou = Math.round(100.0 * (intervalo - faltam) / intervalo);
		return (int) Math.clamp(passou, 0, 100);
	}

}
