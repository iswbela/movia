package br.com.movia.configuracoes.internal;

import java.text.NumberFormat;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.documentos.FaixasDosPrazos;
import br.com.movia.empresas.DadosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.manutencao.LimitesDaPreventiva;
import br.com.movia.ponto.RegrasDaJornada;

/**
 * As seções das Configurações (demanda 035; os dados da empresa saíram na 046 para o cadastro do cliente). Cada seção salva sozinha, numa transação: confere os
 * campos, compara com o que está gravado (sem mudança, nada é gravado nem entra no histórico), grava no dono
 * conferindo a versão (RN-10) e registra no histórico da empresa, na mesma transação (RN-12).
 */
@Service
class ServicoDeConfiguracoes {

	/** Entidade das entradas no histórico; o registro é o id da empresa. */
	static final String ENTIDADE = "configuracoes";
	static final int POR_PAGINA = 10;

	static final String PRAZO_FORA = "Use um número de 0 a 365 dias.";
	static final String PRAZO_INCOERENTE = "O prazo crítico precisa ser menor que o de atenção.";
	static final String KM_FORA = "Use de 100 a 20.000 km.";
	static final String DIAS_FORA = "Use de 1 a 90 dias.";
	static final String JORNADA_DIARIA_FORA = "Use de 01:00 a 12:00.";
	static final String JORNADA_SEMANAL_FORA = "Use de 01:00 a 72:00.";
	static final String PERCENTUAL_FORA = "Use de 0 a 200%.";
	static final String HORARIO_FORA = "Use um horário de 00:00 a 23:59.";
	static final String NOTURNO_IGUAL = "O início e o fim do noturno precisam ser diferentes.";
	static final String HORA_NOTURNA_FORA = "Use de 30:00 a 60:00.";
	static final String DIRECAO_FORA = "Use de 01:00 a 12:00.";
	static final String PAUSA_FORA = "Use de 00:05 a 04:00.";
	static final String JORNADA_COM_INTERVALO_FORA = "Use de 01:00 a 12:00.";
	static final String EXTRA_MAXIMA_FORA = "Use de 00:00 a 12:00.";

	/**
	 * Campos gravados no histórico; o texto da linha é montado na leitura. Nome, telefone e logo saíram das
	 * Configurações na demanda 046 (agora no cadastro do cliente), mas as entradas antigas continuam aqui.
	 */
	static final String NOME = "nome";
	static final String TELEFONE = "telefone";
	static final String LOGO = "logo";
	static final String SIGLA = "sigla";
	static final String CRITICO = "critico_dias";
	static final String ATENCAO = "atencao_dias";
	static final String PREVENTIVA_KM = "preventiva_km";
	static final String PREVENTIVA_DIAS = "preventiva_dias";
	static final String JORNADA_DIARIA = "jornada_diaria";
	static final String JORNADA_SEMANAL = "jornada_semanal";
	static final String EXTRA_UTIL = "extra_util";
	static final String EXTRA_DOMINGO = "extra_domingo";
	static final String NOTURNO_INICIO = "noturno_inicio";
	static final String NOTURNO_FIM = "noturno_fim";
	static final String HORA_NOTURNA = "hora_noturna";
	static final String ADICIONAL_NOTURNO = "adicional_noturno";
	static final String DIRECAO_CONTINUA = "direcao_continua";
	static final String PAUSA_DA_DIRECAO = "pausa_da_direcao";
	static final String INTERVALO_MINIMO = "intervalo_minimo";
	static final String JORNADA_COM_INTERVALO = "jornada_com_intervalo";
	static final String EXTRA_MAXIMA = "extra_maxima";

	record Empresa(String codigo, String nome, String telefone, UUID logo, int versao) {
	}

	record Prazos(int criticoDias, int atencaoDias, int versao) {
	}

	record Preventiva(int km, int dias, int versao) {
	}

	/**
	 * Regras de jornada dos motoristas (047a, RN-5): minutos, percentuais e a hora noturna em segundos; e os limites
	 * das infrações (047c), em minutos.
	 */
	record Jornada(int jornadaDiaria, int jornadaSemanal, int extraUtil, int extraDomingo, int noturnoInicio,
			int noturnoFim, int horaNoturna, int adicionalNoturno, int direcaoContinua, int pausaDaDirecao,
			int intervaloMinimo, int jornadaComIntervalo, int extraMaxima, int versao) {
	}

	/** Os limites das infrações pedidos (047c), em minutos; nulo fica como está. */
	record LimitesPedidos(Integer direcaoContinua, Integer pausaDaDirecao, Integer intervaloMinimo,
			Integer jornadaComIntervalo, Integer extraMaxima) {
	}

	record Configuracoes(Empresa empresa, Prazos prazos, Preventiva preventiva, Jornada jornada) {
	}

	/** @param autor o nome de quem mudou, ou "Equipe Movia" para o admin do sistema (ADR-021) */
	record EntradaDoHistorico(Instant quando, String autor, List<String> linhas) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, boolean temMais) {
	}

	/** O logo atual, para o menu. */
	record ArquivoDoLogo(byte[] conteudo, String tipo) {
	}

	private final DadosDaEmpresa dados;
	private final FaixasDosPrazos faixas;
	private final LimitesDaPreventiva limites;
	private final RegrasDaJornada jornada;
	private final ArquivosDaEmpresa arquivos;
	private final RegistroDeHistorico registro;
	private final HistoricoDeRegistros historico;
	private final TransactionTemplate transacao;

	ServicoDeConfiguracoes(DadosDaEmpresa dados, FaixasDosPrazos faixas, LimitesDaPreventiva limites,
			RegrasDaJornada jornada, ArquivosDaEmpresa arquivos, RegistroDeHistorico registro, HistoricoDeRegistros historico,
			TransactionTemplate transacao) {
		this.dados = dados;
		this.faixas = faixas;
		this.limites = limites;
		this.jornada = jornada;
		this.arquivos = arquivos;
		this.registro = registro;
		this.historico = historico;
		this.transacao = transacao;
	}

	Configuracoes ler() {
		return transacao.execute(s -> lerNaTransacao());
	}

	private Configuracoes lerNaTransacao() {
		DadosDaEmpresa.Dados d = dados.ler();
		FaixasDosPrazos.Faixas f = faixas.ler();
		LimitesDaPreventiva.Limites l = limites.ler();
		RegrasDaJornada.Regras j = jornada.ler();
		return new Configuracoes(
				new Empresa(d.codigo(), d.nome(), d.telefone(), d.logo() == null ? null : d.logo().id(), d.versao()),
				new Prazos(f.criticoDias(), f.atencaoDias(), f.versao()), new Preventiva(l.km(), l.dias(), l.versao()),
				new Jornada(j.jornadaDiaria(), j.jornadaSemanal(), j.extraUtil(), j.extraDomingo(), j.noturnoInicio(),
						j.noturnoFim(), j.horaNoturna(), j.adicionalNoturno(), j.limites().direcaoContinua(),
						j.limites().pausaDaDirecao(), j.limites().intervaloMinimo(), j.limites().jornadaComIntervalo(),
						j.limites().extraMaxima(), j.versao()));
	}

	// --- Prazos dos documentos (RN-7 e RN-8) ---

	Configuracoes salvarPrazos(Integer critico, Integer atencao, int versao) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (critico == null || critico < 0 || critico > 365) {
			erros.put("criticoDias", PRAZO_FORA);
		}
		if (atencao == null || atencao < 0 || atencao > 365) {
			erros.put("atencaoDias", PRAZO_FORA);
		}
		if (erros.isEmpty() && critico >= atencao) {
			erros.put("criticoDias", PRAZO_INCOERENTE);
		}
		if (!erros.isEmpty()) {
			throw ProblemaDeConfiguracoes.camposInvalidos(erros);
		}
		return transacao.execute(s -> {
			FaixasDosPrazos.Faixas atual = faixas.ler();
			List<Alteracao> alteracoes = new ArrayList<>();
			if (atual.criticoDias() != critico) {
				alteracoes.add(alteracao(CRITICO, String.valueOf(atual.criticoDias()), String.valueOf(critico)));
			}
			if (atual.atencaoDias() != atencao) {
				alteracoes.add(alteracao(ATENCAO, String.valueOf(atual.atencaoDias()), String.valueOf(atencao)));
			}
			if (alteracoes.isEmpty()) {
				return lerNaTransacao();
			}
			if (atual.versao() != versao || !faixas.gravar(critico, atencao, versao)) {
				throw ProblemaDeConfiguracoes.conflito();
			}
			registrar("prazos", alteracoes);
			return lerNaTransacao();
		});
	}

	// --- Manutenção preventiva (RN-9) ---

	Configuracoes salvarPreventiva(Integer km, Integer dias, int versao) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (km == null || km < 100 || km > 20000) {
			erros.put("km", KM_FORA);
		}
		if (dias == null || dias < 1 || dias > 90) {
			erros.put("dias", DIAS_FORA);
		}
		if (!erros.isEmpty()) {
			throw ProblemaDeConfiguracoes.camposInvalidos(erros);
		}
		return transacao.execute(s -> {
			LimitesDaPreventiva.Limites atual = limites.ler();
			List<Alteracao> alteracoes = new ArrayList<>();
			if (atual.km() != km) {
				alteracoes.add(alteracao(PREVENTIVA_KM, String.valueOf(atual.km()), String.valueOf(km)));
			}
			if (atual.dias() != dias) {
				alteracoes.add(alteracao(PREVENTIVA_DIAS, String.valueOf(atual.dias()), String.valueOf(dias)));
			}
			if (alteracoes.isEmpty()) {
				return lerNaTransacao();
			}
			if (atual.versao() != versao || !limites.gravar(km, dias, versao)) {
				throw ProblemaDeConfiguracoes.conflito();
			}
			registrar("preventiva", alteracoes);
			return lerNaTransacao();
		});
	}

	// --- Jornada dos motoristas (047a, RN-5) ---

	Configuracoes salvarJornada(Integer diaria, Integer semanal, Integer extraUtil, Integer extraDomingo,
			Integer noturnoInicio, Integer noturnoFim, Integer horaNoturna, Integer adicionalNoturno,
			LimitesPedidos limites, int versao) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (limites.direcaoContinua() != null && fora(limites.direcaoContinua(), 60, 720)) {
			erros.put("direcaoContinua", DIRECAO_FORA);
		}
		if (limites.pausaDaDirecao() != null && fora(limites.pausaDaDirecao(), 5, 240)) {
			erros.put("pausaDaDirecao", PAUSA_FORA);
		}
		if (limites.intervaloMinimo() != null && fora(limites.intervaloMinimo(), 5, 240)) {
			erros.put("intervaloMinimo", PAUSA_FORA);
		}
		if (limites.jornadaComIntervalo() != null && fora(limites.jornadaComIntervalo(), 60, 720)) {
			erros.put("jornadaComIntervalo", JORNADA_COM_INTERVALO_FORA);
		}
		if (limites.extraMaxima() != null && fora(limites.extraMaxima(), 0, 720)) {
			erros.put("extraMaxima", EXTRA_MAXIMA_FORA);
		}
		if (fora(diaria, 60, 720)) {
			erros.put("jornadaDiaria", JORNADA_DIARIA_FORA);
		}
		if (fora(semanal, 60, 4320)) {
			erros.put("jornadaSemanal", JORNADA_SEMANAL_FORA);
		}
		if (fora(extraUtil, 0, 200)) {
			erros.put("extraUtil", PERCENTUAL_FORA);
		}
		if (fora(extraDomingo, 0, 200)) {
			erros.put("extraDomingo", PERCENTUAL_FORA);
		}
		if (fora(noturnoInicio, 0, 1439)) {
			erros.put("noturnoInicio", HORARIO_FORA);
		}
		if (fora(noturnoFim, 0, 1439)) {
			erros.put("noturnoFim", HORARIO_FORA);
		}
		if (!erros.containsKey("noturnoInicio") && !erros.containsKey("noturnoFim")
				&& noturnoInicio.equals(noturnoFim)) {
			erros.put("noturnoFim", NOTURNO_IGUAL);
		}
		if (fora(horaNoturna, 1800, 3600)) {
			erros.put("horaNoturna", HORA_NOTURNA_FORA);
		}
		if (fora(adicionalNoturno, 0, 200)) {
			erros.put("adicionalNoturno", PERCENTUAL_FORA);
		}
		if (!erros.isEmpty()) {
			throw ProblemaDeConfiguracoes.camposInvalidos(erros);
		}
		return transacao.execute(s -> {
			RegrasDaJornada.Regras atual = jornada.ler();
			List<Alteracao> alteracoes = new ArrayList<>();
			mudou(alteracoes, JORNADA_DIARIA, atual.jornadaDiaria(), diaria);
			mudou(alteracoes, JORNADA_SEMANAL, atual.jornadaSemanal(), semanal);
			mudou(alteracoes, EXTRA_UTIL, atual.extraUtil(), extraUtil);
			mudou(alteracoes, EXTRA_DOMINGO, atual.extraDomingo(), extraDomingo);
			mudou(alteracoes, NOTURNO_INICIO, atual.noturnoInicio(), noturnoInicio);
			mudou(alteracoes, NOTURNO_FIM, atual.noturnoFim(), noturnoFim);
			mudou(alteracoes, HORA_NOTURNA, atual.horaNoturna(), horaNoturna);
			mudou(alteracoes, ADICIONAL_NOTURNO, atual.adicionalNoturno(), adicionalNoturno);
			RegrasDaJornada.Limites antes = atual.limites();
			RegrasDaJornada.Limites depois = new RegrasDaJornada.Limites(
					ouAtual(limites.direcaoContinua(), antes.direcaoContinua()),
					ouAtual(limites.pausaDaDirecao(), antes.pausaDaDirecao()),
					ouAtual(limites.intervaloMinimo(), antes.intervaloMinimo()),
					ouAtual(limites.jornadaComIntervalo(), antes.jornadaComIntervalo()),
					ouAtual(limites.extraMaxima(), antes.extraMaxima()));
			mudou(alteracoes, DIRECAO_CONTINUA, antes.direcaoContinua(), depois.direcaoContinua());
			mudou(alteracoes, PAUSA_DA_DIRECAO, antes.pausaDaDirecao(), depois.pausaDaDirecao());
			mudou(alteracoes, INTERVALO_MINIMO, antes.intervaloMinimo(), depois.intervaloMinimo());
			mudou(alteracoes, JORNADA_COM_INTERVALO, antes.jornadaComIntervalo(), depois.jornadaComIntervalo());
			mudou(alteracoes, EXTRA_MAXIMA, antes.extraMaxima(), depois.extraMaxima());
			if (alteracoes.isEmpty()) {
				return lerNaTransacao();
			}
			RegrasDaJornada.Regras novas = new RegrasDaJornada.Regras(diaria, semanal, extraUtil, extraDomingo,
					noturnoInicio, noturnoFim, horaNoturna, adicionalNoturno, depois, versao);
			if (atual.versao() != versao || !jornada.gravar(novas, versao)) {
				throw ProblemaDeConfiguracoes.conflito();
			}
			registrar("jornada", alteracoes);
			return lerNaTransacao();
		});
	}

	private static int ouAtual(Integer pedido, int atual) {
		return pedido == null ? atual : pedido;
	}

	private static boolean fora(Integer valor, int minimo, int maximo) {
		return valor == null || valor < minimo || valor > maximo;
	}

	private static void mudou(List<Alteracao> alteracoes, String campo, int antes, int depois) {
		if (antes != depois) {
			alteracoes.add(alteracao(campo, String.valueOf(antes), String.valueOf(depois)));
		}
	}

	// --- Histórico (RN-12) e logo ---

	PaginaDoHistorico historico(int pagina) {
		UUID empresa = empresa();
		HistoricoDeRegistros.Pagina p = transacao
			.execute(s -> historico.consultarAlteracoes(ENTIDADE, empresa, pagina, POR_PAGINA));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorAdminDoSistema() ? "Equipe Movia" : e.autorNome(),
					e.alteracoes().stream().map(ServicoDeConfiguracoes::linha).toList()))
			.toList();
		return new PaginaDoHistorico(itens, (long) (pagina + 1) * POR_PAGINA < p.total());
	}

	ArquivoDoLogo logo() {
		DadosDaEmpresa.Logo logo = transacao.execute(s -> dados.ler().logo());
		if (logo == null) {
			throw ProblemaDeConfiguracoes.semLogo();
		}
		try {
			return new ArquivoDoLogo(arquivos.ler(logo.chave()), logo.tipo());
		}
		catch (ArquivosDaEmpresa.Indisponivel erro) {
			throw ProblemaDeConfiguracoes.logoIndisponivel();
		}
	}

	/**
	 * "Nome: Irmãos Lessa → Irmãos Lessa Transportes", "Telefone: — → (31) 3333-4444", "Logo: enviado",
	 * "Crítico a partir de: 15 → 7 dias", "Preventiva próxima: 1.000 → 400 km" (RN-12).
	 */
	static String linha(Alteracao a) {
		return switch (a.campo()) {
			case NOME -> "Nome: " + traco(a.antes()) + " → " + traco(a.depois());
			case TELEFONE -> "Telefone: " + traco(telefone(a.antes())) + " → " + traco(telefone(a.depois()));
			case LOGO -> "Logo: " + a.depois();
			case SIGLA -> "Sigla: " + traco(a.antes()) + " → " + traco(a.depois());
			case CRITICO -> "Crítico a partir de: " + a.antes() + " → " + a.depois() + " dias";
			case ATENCAO -> "Atenção a partir de: " + a.antes() + " → " + a.depois() + " dias";
			case PREVENTIVA_KM -> "Preventiva próxima: " + milhar(a.antes()) + " → " + milhar(a.depois()) + " km";
			case PREVENTIVA_DIAS -> "Preventiva próxima: " + a.antes() + " → " + a.depois() + " dias";
			case JORNADA_DIARIA -> "Jornada diária: " + horas(a.antes()) + " → " + horas(a.depois());
			case JORNADA_SEMANAL -> "Jornada semanal: " + horas(a.antes()) + " → " + horas(a.depois());
			case EXTRA_UTIL -> "Extra no dia útil e no sábado: " + a.antes() + "% → " + a.depois() + "%";
			case EXTRA_DOMINGO -> "Extra no domingo: " + a.antes() + "% → " + a.depois() + "%";
			case NOTURNO_INICIO -> "Noturno começa às: " + horas(a.antes()) + " → " + horas(a.depois());
			case NOTURNO_FIM -> "Noturno termina às: " + horas(a.antes()) + " → " + horas(a.depois());
			case HORA_NOTURNA -> "Hora noturna: " + horas(a.antes()) + " → " + horas(a.depois());
			case ADICIONAL_NOTURNO -> "Adicional noturno: " + a.antes() + "% → " + a.depois() + "%";
			case DIRECAO_CONTINUA -> "Direção contínua: " + horas(a.antes()) + " → " + horas(a.depois());
			case PAUSA_DA_DIRECAO -> "Pausa que zera a direção: " + horas(a.antes()) + " → " + horas(a.depois());
			case INTERVALO_MINIMO -> "Intervalo mínimo: " + horas(a.antes()) + " → " + horas(a.depois());
			case JORNADA_COM_INTERVALO -> "Intervalo obrigatório acima de: " + horas(a.antes()) + " → "
					+ horas(a.depois());
			case EXTRA_MAXIMA -> "Extra máxima no dia: " + horas(a.antes()) + " → " + horas(a.depois());
			default -> a.campo() + ": " + traco(a.antes()) + " → " + traco(a.depois());
		};
	}

	/** "3133334444" vira "(31) 3333-4444"; "31999999999" vira "(31) 99999-9999". */
	static String telefone(String digitos) {
		if (digitos == null || !digitos.matches("\\d{10,11}")) {
			return digitos;
		}
		String numero = digitos.substring(2);
		int corte = numero.length() - 4;
		return "(" + digitos.substring(0, 2) + ") " + numero.substring(0, corte) + "-" + numero.substring(corte);
	}

	/**
	 * "480" (minutos) vira "08:00"; na hora noturna, "3150" (segundos) vira "52:30": a mesma conta, em minutos e
	 * segundos.
	 */
	private static String horas(String valor) {
		int v = Integer.parseInt(valor);
		return "%02d:%02d".formatted(v / 60, v % 60);
	}

	private static String milhar(String numero) {
		return NumberFormat.getIntegerInstance(Locale.forLanguageTag("pt-BR")).format(Long.parseLong(numero));
	}

	private static String traco(String valor) {
		return valor == null ? "—" : valor;
	}

	private static Alteracao alteracao(String campo, String antes, String depois) {
		return new Alteracao(campo, antes, depois, false);
	}

	private void registrar(String secao, List<Alteracao> alteracoes) {
		registro.registrar(ENTIDADE, empresa(), Operacao.ALTERACAO, alteracoes, Map.of("secao", secao));
	}

	private static UUID empresa() {
		return EmpresaContexto.atual().orElseThrow(() -> new IllegalStateException("Configurações sem empresa"));
	}

}
