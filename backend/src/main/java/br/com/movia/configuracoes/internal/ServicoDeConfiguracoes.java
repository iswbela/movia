package br.com.movia.configuracoes.internal;

import java.text.NumberFormat;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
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

/**
 * As três seções das Configurações (demanda 035). Cada seção salva sozinha, numa transação: confere os
 * campos, compara com o que está gravado (sem mudança, nada é gravado nem entra no histórico), grava no dono
 * conferindo a versão (RN-10) e registra no histórico da empresa, na mesma transação (RN-12).
 */
@Service
class ServicoDeConfiguracoes {

	/** Entidade das entradas no histórico; o registro é o id da empresa. */
	static final String ENTIDADE = "configuracoes";
	static final int POR_PAGINA = 10;

	static final String NOME_VAZIO = "Informe o nome da empresa.";
	static final String NOME_CURTO = "Use pelo menos 2 caracteres.";
	static final String NOME_LONGO = "Use até 120 caracteres.";
	static final String TELEFONE_INVALIDO = "Informe o telefone com DDD.";
	static final String PRAZO_FORA = "Use um número de 0 a 365 dias.";
	static final String PRAZO_INCOERENTE = "O prazo crítico precisa ser menor que o de atenção.";
	static final String KM_FORA = "Use de 100 a 20.000 km.";
	static final String DIAS_FORA = "Use de 1 a 90 dias.";

	/** Campos gravados no histórico; o texto da linha é montado na leitura. */
	static final String NOME = "nome";
	static final String TELEFONE = "telefone";
	static final String LOGO = "logo";
	static final String CRITICO = "critico_dias";
	static final String ATENCAO = "atencao_dias";
	static final String PREVENTIVA_KM = "preventiva_km";
	static final String PREVENTIVA_DIAS = "preventiva_dias";

	enum AcaoDoLogo {
		MANTER, TROCAR, REMOVER
	}

	record Empresa(String codigo, String nome, String telefone, UUID logo, int versao) {
	}

	record Prazos(int criticoDias, int atencaoDias, int versao) {
	}

	record Preventiva(int km, int dias, int versao) {
	}

	record Configuracoes(Empresa empresa, Prazos prazos, Preventiva preventiva) {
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
	private final ArquivosDaEmpresa arquivos;
	private final RegistroDeHistorico registro;
	private final HistoricoDeRegistros historico;
	private final TransactionTemplate transacao;

	ServicoDeConfiguracoes(DadosDaEmpresa dados, FaixasDosPrazos faixas, LimitesDaPreventiva limites,
			ArquivosDaEmpresa arquivos, RegistroDeHistorico registro, HistoricoDeRegistros historico,
			TransactionTemplate transacao) {
		this.dados = dados;
		this.faixas = faixas;
		this.limites = limites;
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
		return new Configuracoes(
				new Empresa(d.codigo(), d.nome(), d.telefone(), d.logo() == null ? null : d.logo().id(), d.versao()),
				new Prazos(f.criticoDias(), f.atencaoDias(), f.versao()), new Preventiva(l.km(), l.dias(), l.versao()));
	}

	// --- Dados da empresa (RN-3 a RN-6) ---

	/**
	 * @param arquivo o logo novo, com {@link AcaoDoLogo#TROCAR}
	 */
	Configuracoes salvarEmpresa(String nome, String telefone, AcaoDoLogo acao, byte[] arquivo, int versao) {
		Map<String, String> erros = new LinkedHashMap<>();
		String nomeLimpo = nome == null ? "" : nome.strip();
		if (nomeLimpo.isEmpty()) {
			erros.put("nome", NOME_VAZIO);
		}
		else if (nomeLimpo.length() > 120) {
			erros.put("nome", NOME_LONGO);
		}
		else if (nomeLimpo.length() < 2) {
			erros.put("nome", NOME_CURTO);
		}
		String digitos = telefone == null ? "" : telefone.replaceAll("\\D", "");
		if (!digitos.isEmpty() && !digitos.matches("[1-9]\\d{9,10}")) {
			erros.put("telefone", TELEFONE_INVALIDO);
		}
		AcaoDoLogo logo = acao == null ? AcaoDoLogo.MANTER : acao;
		String tipo = null;
		if (logo == AcaoDoLogo.TROCAR) {
			tipo = ConferenciaDoLogo.tipo(arquivo);
			if (tipo == null) {
				erros.put("logo", ConferenciaDoLogo.RECUSADO);
			}
		}
		if (!erros.isEmpty()) {
			throw ProblemaDeConfiguracoes.camposInvalidos(erros);
		}
		String novoTelefone = digitos.isEmpty() ? null : digitos;
		String tipoDoLogo = tipo;
		return transacao.execute(s -> {
			DadosDaEmpresa.Dados atual = dados.ler();
			List<Alteracao> alteracoes = new ArrayList<>();
			if (!atual.nome().equals(nomeLimpo)) {
				alteracoes.add(alteracao(NOME, atual.nome(), nomeLimpo));
			}
			if (!Objects.equals(atual.telefone(), novoTelefone)) {
				alteracoes.add(alteracao(TELEFONE, atual.telefone(), novoTelefone));
			}
			if (logo == AcaoDoLogo.TROCAR) {
				alteracoes.add(alteracao(LOGO, null, atual.logo() == null ? "enviado" : "trocado"));
			}
			else if (logo == AcaoDoLogo.REMOVER && atual.logo() != null) {
				alteracoes.add(alteracao(LOGO, null, "removido"));
			}
			if (alteracoes.isEmpty()) {
				return lerNaTransacao();
			}
			if (atual.versao() != versao) {
				throw ProblemaDeConfiguracoes.conflito();
			}
			DadosDaEmpresa.LogoNovo logoNovo = null;
			if (logo == AcaoDoLogo.TROCAR) {
				try {
					logoNovo = new DadosDaEmpresa.LogoNovo(arquivos.guardar("logo", tipoDoLogo, arquivo), tipoDoLogo,
							arquivo.length);
				}
				catch (ArquivosDaEmpresa.Indisponivel erro) {
					throw ProblemaDeConfiguracoes.storageForaDoAr();
				}
			}
			boolean gravou = dados.gravar(versao, new DadosDaEmpresa.Mudanca(nomeLimpo, novoTelefone, logoNovo,
					logo == AcaoDoLogo.REMOVER));
			if (!gravou) {
				throw ProblemaDeConfiguracoes.conflito();
			}
			registrar("empresa", alteracoes);
			return lerNaTransacao();
		});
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
			case CRITICO -> "Crítico a partir de: " + a.antes() + " → " + a.depois() + " dias";
			case ATENCAO -> "Atenção a partir de: " + a.antes() + " → " + a.depois() + " dias";
			case PREVENTIVA_KM -> "Preventiva próxima: " + milhar(a.antes()) + " → " + milhar(a.depois()) + " km";
			case PREVENTIVA_DIAS -> "Preventiva próxima: " + a.antes() + " → " + a.depois() + " dias";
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
