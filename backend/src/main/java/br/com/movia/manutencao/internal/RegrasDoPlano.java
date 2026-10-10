package br.com.movia.manutencao.internal;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * Próximo, "faltam" e situação de um item do plano preventivo, calculados na leitura (demanda 024,
 * RN-2): vencida se faltam menos de 0 km ou 0 dias; próxima se faltam até 1.000 km ou 15 dias; senão
 * em dia. Com km e dias, vale a pior das duas. Os limites viram configuração por empresa na 024b.
 */
final class RegrasDoPlano {

	/** [HIPÓTESE] da 024 (RN-2). */
	static final int LIMITE_KM = 1000;
	/** [HIPÓTESE] da 024 (RN-2). */
	static final int LIMITE_DIAS = 15;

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
		Integer proximoKm = intervaloKm != null && ultimoKm != null ? ultimoKm + intervaloKm : null;
		LocalDate proximaData = intervaloDias != null && ultimaData != null ? ultimaData.plusDays(intervaloDias) : null;
		Integer faltamKm = proximoKm != null && kmAtual != null ? proximoKm - kmAtual : null;
		Integer faltamDias = proximaData != null ? (int) ChronoUnit.DAYS.between(hoje, proximaData) : null;
		Situacao porKm = faltamKm == null ? null : situacao(faltamKm, LIMITE_KM);
		Situacao porDias = faltamDias == null ? null : situacao(faltamDias, LIMITE_DIAS);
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
