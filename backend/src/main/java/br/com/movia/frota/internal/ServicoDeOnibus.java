package br.com.movia.frota.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.LeiturasSensiveis;
import br.com.movia.auditoria.Operacao;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DocumentosDosDonos.LinhaDoCadastro;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Regras do cadastro de ônibus (demanda 006): validação com as mesmas mensagens da tela,
 * unicidade de prefixo e placa na empresa (contando os desativados), edição simultânea,
 * desativação com motivo e histórico. A 011c traz RENAVAM e chassi (sensíveis, com "Mostrar") e o
 * passo Documentos do painel, gravado junto com o cadastro (tudo ou nada). O isolamento entre
 * empresas vem do banco (RLS).
 */
@Service
class ServicoDeOnibus {

	static final String ENTIDADE = "onibus";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final Pattern PREFIXO = Pattern.compile("^[A-Z0-9-]{1,10}$");
	private static final Pattern PLACA = Pattern.compile("^[A-Z]{3}[0-9]([0-9]{3}|[A-Z][0-9]{2})$");
	private static final List<String> TIPOS = List.of("onibus", "micro", "van");
	private static final Map<String, String> MOTIVOS = Map.of("vendido", "Vendido", "sucata", "Sucata", "devolvido",
			"Devolvido");
	private static final String ALTERADO_POR_OUTRA_PESSOA = "Este ônibus foi alterado por outra pessoa enquanto você "
			+ "editava. Feche e abra de novo para ver a versão atual.";

	/** Dados digitados no painel "Novo ônibus" / "Editar". */
	record Dados(String prefixo, String placa, String tipo, String modelo, String carroceria, Integer ano,
			Integer lugares, Integer kmAtual, Boolean arCondicionado, Boolean acessibilidade) {
	}

	/** RENAVAM e chassi digitados no passo Documentos (011c); nulo ou vazio mantém o atual. */
	record Crlv(String renavam, String chassi) {

		static final Crlv NENHUM = new Crlv(null, null);

	}

	private final Veiculos veiculos;
	private final TransactionTemplate transacao;
	private final Auditoria auditoria;
	private final HistoricoDeRegistros historico;
	private final LeiturasSensiveis leituras;
	private final DocumentosDosDonos documentos;
	private final FotosDoOnibus fotos;
	private final Clock relogio;

	ServicoDeOnibus(Veiculos veiculos, TransactionTemplate transacao, Auditoria auditoria,
			HistoricoDeRegistros historico, LeiturasSensiveis leituras, DocumentosDosDonos documentos,
			FotosDoOnibus fotos, Optional<Clock> relogio) {
		this.veiculos = veiculos;
		this.transacao = transacao;
		this.auditoria = auditoria;
		this.historico = historico;
		this.leituras = leituras;
		this.documentos = documentos;
		this.fotos = fotos;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	List<Veiculo> listar() {
		return transacao.execute(s -> veiculos.findAll(Sort.by("prefixo")));
	}

	Veiculo buscar(UUID id) {
		return transacao.execute(s -> carregar(id));
	}

	/** Para alterar documentos: 404 se não existe na empresa, 409 se está desativado (011a, RN-17). */
	Veiculo exigirNaFrota(UUID id) {
		Veiculo onibus = buscar(id);
		if (!onibus.isAtivo()) {
			throw ProblemaDaFrota.conflito("Ônibus desativado não pode ser editado. Reative antes.");
		}
		return onibus;
	}

	Veiculo cadastrar(Dados dados) {
		return cadastrar(dados, Crlv.NENHUM, List.of());
	}

	/** Cadastro com o passo Documentos (011c): ônibus, RENAVAM, chassi e documentos juntos. */
	Veiculo cadastrar(Dados dados, Crlv crlv, List<LinhaDoCadastro> linhas) {
		String prefixo = normalizarPrefixo(dados.prefixo());
		String placa = normalizarPlaca(dados.placa());
		Map<String, String> errosDoCrlv = new LinkedHashMap<>();
		String renavam = renavam(crlv, errosDoCrlv);
		String chassi = chassi(crlv, errosDoCrlv);
		try {
			return transacao.execute(s -> {
				Map<String, String> erros = validar(dados, prefixo, placa, true);
				erros.putAll(errosDoCrlv);
				erros.putAll(duplicidades(prefixo, placa, null));
				erros.putAll(duplicidadesDoCrlv(renavam, chassi, null));
				if (!erros.isEmpty()) {
					throw ProblemaDaFrota.camposInvalidos(erros);
				}
				return gravarNovo(dados, prefixo, placa, renavam, chassi, linhas);
			});
		}
		catch (DataIntegrityViolationException corrida) {
			// Dois cadastros ao mesmo tempo: o banco garante a unicidade e o segundo recebe a mensagem.
			throw ProblemaDaFrota.camposInvalidos(transacao.execute(s -> {
				Map<String, String> erros = duplicidades(prefixo, placa, null);
				erros.putAll(duplicidadesDoCrlv(renavam, chassi, null));
				return erros;
			}));
		}
	}

	/**
	 * Grava um ônibus novo já conferido (prefixo e placa normalizados, RENAVAM e chassi válidos ou
	 * nulos), com os documentos, na transação de quem chama: o painel (011c) e a importação (012).
	 */
	Veiculo gravarNovo(Dados dados, String prefixo, String placa, String renavam, String chassi,
			List<LinhaDoCadastro> linhas) {
		UUID empresa = EmpresaContexto.atual().orElseThrow();
		Veiculo novo = new Veiculo(empresa, prefixo, placa, dados.tipo(), dados.modelo().strip(),
				vazioComoNulo(dados.carroceria()), dados.ano(), dados.lugares(), dados.kmAtual(), dados.arCondicionado(),
				dados.acessibilidade());
		novo.trocarCrlv(renavam, chassi);
		veiculos.saveAndFlush(novo);
		documentos.aplicarNoCadastro(DonoTipo.VEICULO, novo.getId(), ENTIDADE, linhas);
		return novo;
	}

	/** Devolve quantos campos mudaram (0 quando nada mudou, sem entrada no histórico). */
	int editar(UUID id, int versao, Dados dados) {
		return editar(id, versao, dados, Crlv.NENHUM, List.of());
	}

	/**
	 * Edição com o passo Documentos (011c), tudo ou nada. Devolve quantas linhas entram no histórico
	 * (campos do ônibus, RENAVAM, chassi e cada mudança de documento).
	 */
	int editar(UUID id, int versao, Dados dados, Crlv crlv, List<LinhaDoCadastro> linhas) {
		return editar(id, versao, dados, crlv, linhas, FotosDoOnibus.Pedido.NADA);
	}

	/**
	 * Edição com os passos Documentos (011c) e Fotos (054), tudo ou nada: as fotos são conferidas antes (422 no
	 * campo {@code fotos.<posição>}) e gravadas na mesma transação; com o storage fora do ar, 503 e nada muda (054,
	 * RN-4). Devolve quantas linhas entram no histórico.
	 */
	int editar(UUID id, int versao, Dados dados, Crlv crlv, List<LinhaDoCadastro> linhas,
			FotosDoOnibus.Pedido pedidoDeFotos) {
		String placa = normalizarPlaca(dados.placa());
		Map<String, String> errosDoCrlv = new LinkedHashMap<>();
		List<FotosDoOnibus.FotoConferida> fotosConferidas = FotosDoOnibus.conferir(pedidoDeFotos, errosDoCrlv);
		String renavam = renavam(crlv, errosDoCrlv);
		String chassi = chassi(crlv, errosDoCrlv);
		try {
			return transacao.execute(s -> {
				Veiculo onibus = carregar(id);
				if (!onibus.isAtivo()) {
					throw ProblemaDaFrota.conflito("Ônibus desativado não pode ser editado. Reative antes.");
				}
				if (dados.prefixo() != null && !normalizarPrefixo(dados.prefixo()).equals(onibus.getPrefixo())) {
					throw ProblemaDaFrota.camposInvalidos(Map.of("prefixo", "O prefixo não muda depois de cadastrado."));
				}
				if (onibus.getVersao() != versao) {
					throw ProblemaDaFrota.conflito(ALTERADO_POR_OUTRA_PESSOA);
				}
				Map<String, String> erros = validar(dados, onibus.getPrefixo(), placa, false);
				erros.putAll(errosDoCrlv);
				erros.putAll(duplicidades(null, placa, onibus.getId()));
				erros.putAll(duplicidadesDoCrlv(renavam, chassi, onibus.getId()));
				if (!erros.isEmpty()) {
					throw ProblemaDaFrota.camposInvalidos(erros);
				}
				int mudancas = onibus.atualizar(placa, dados.tipo(), dados.modelo().strip(),
						vazioComoNulo(dados.carroceria()), dados.ano(), dados.lugares(), dados.kmAtual(),
						dados.arCondicionado(), dados.acessibilidade());
				mudancas += onibus.trocarCrlv(renavam, chassi);
				veiculos.flush();
				mudancas += documentos.aplicarNoCadastro(DonoTipo.VEICULO, onibus.getId(), ENTIDADE, linhas);
				return mudancas + fotos.aplicar(onibus.getId(), fotosConferidas, pedidoDeFotos.excluidas());
			});
		}
		catch (FotosDoOnibus.Indisponivel foraDoAr) {
			throw ProblemaDaFrota.indisponivel(FotosDoOnibus.STORAGE_FORA_DO_AR);
		}
		catch (DataIntegrityViolationException corrida) {
			throw ProblemaDaFrota.camposInvalidos(transacao.execute(s -> {
				Map<String, String> erros = duplicidades(null, placa, id);
				erros.putAll(duplicidadesDoCrlv(renavam, chassi, id));
				return erros;
			}));
		}
		catch (DocumentosDosDonos.DocumentoAlteradoPorOutraPessoa | OptimisticLockingFailureException corrida) {
			// Outra pessoa mudou o ônibus ou um documento dele depois que o painel abriu (006, RN-23).
			throw ProblemaDaFrota.conflito(ALTERADO_POR_OUTRA_PESSOA);
		}
	}

	/**
	 * Valor completo de RENAVAM ou chassi, depois de gravar a leitura na mesma transação (falha
	 * fechada, ADR-020). Sem valor informado, devolve nulo e não registra nada.
	 */
	String mostrar(UUID id, String campo) {
		if (!"renavam".equals(campo) && !"chassi".equals(campo)) {
			throw ProblemaDaFrota.naoEncontrado();
		}
		return transacao.execute(s -> {
			Veiculo onibus = carregar(id);
			String valor = "renavam".equals(campo) ? onibus.getRenavam() : onibus.getChassi();
			if (valor != null) {
				leituras.registrar(ENTIDADE, onibus.getId(), campo);
			}
			return valor;
		});
	}

	/** Devolve o motivo como ele aparece na tela (ex.: "Vendido"). */
	String desativar(UUID id, String motivoInformado) {
		String motivo = Auditoria.exigirMotivo(motivoInformado).toLowerCase(Locale.ROOT);
		if (!MOTIVOS.containsKey(motivo)) {
			throw ProblemaDaFrota.invalido("Escolha o motivo: vendido, sucata ou devolvido.");
		}
		String rotulo = MOTIVOS.get(motivo);
		transacao.executeWithoutResult(s -> {
			Veiculo onibus = carregar(id);
			if (!onibus.isAtivo()) {
				throw ProblemaDaFrota.conflito("Este ônibus já está desativado.");
			}
			auditoria.comMotivo(rotulo, Operacao.DESATIVACAO, () -> onibus.desativar(motivo, Instant.now(relogio)));
		});
		return rotulo;
	}

	void reativar(UUID id) {
		transacao.executeWithoutResult(s -> {
			Veiculo onibus = carregar(id);
			if (onibus.isAtivo()) {
				throw ProblemaDaFrota.conflito("Este ônibus já está na frota.");
			}
			auditoria.comMotivo(null, Operacao.REATIVACAO, onibus::reativar);
		});
	}

	HistoricoDeRegistros.Pagina historico(UUID id, int pagina, int tamanho) {
		return transacao.execute(s -> {
			carregar(id);
			// As leituras de RENAVAM e chassi ficam gravadas, mas não aparecem na ficha (011c, RN-4).
			return historico.consultarAlteracoes(ENTIDADE, id, pagina, tamanho);
		});
	}

	private Veiculo carregar(UUID id) {
		return veiculos.findById(id).orElseThrow(ProblemaDaFrota::naoEncontrado);
	}

	/** As regras e mensagens do cadastro (006, RN-20), também usadas na importação (012, RN-14). */
	Map<String, String> validar(Dados d, String prefixo, String placa, boolean novo) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (novo) {
			if (prefixo.isEmpty()) {
				erros.put("prefixo", "Informe o prefixo");
			}
			else if (!PREFIXO.matcher(prefixo).matches()) {
				erros.put("prefixo", "Use letras, números ou hífen (até 10)");
			}
		}
		if (placa.isEmpty()) {
			erros.put("placa", "Informe a placa");
		}
		else if (!PLACA.matcher(placa).matches()) {
			erros.put("placa", "Placa no formato ABC1D23");
		}
		if (d.tipo() == null || !TIPOS.contains(d.tipo())) {
			erros.put("tipo", "Escolha o tipo");
		}
		if (d.modelo() == null || d.modelo().isBlank()) {
			erros.put("modelo", "Informe o modelo");
		}
		else if (d.modelo().strip().length() > 80) {
			erros.put("modelo", "Use até 80 caracteres");
		}
		if (d.carroceria() != null && d.carroceria().strip().length() > 80) {
			erros.put("carroceria", "Use até 80 caracteres");
		}
		int anoMaximo = LocalDate.now(relogio.withZone(FUSO)).getYear() + 1;
		if (d.ano() == null) {
			erros.put("ano", "Informe o ano");
		}
		else if (d.ano() < 1995 || d.ano() > anoMaximo) {
			erros.put("ano", "Ano entre 1995 e " + anoMaximo);
		}
		if (d.lugares() == null) {
			erros.put("lugares", "Informe os lugares");
		}
		else if (d.lugares() < 8 || d.lugares() > 60) {
			erros.put("lugares", "Entre 8 e 60 lugares");
		}
		if (d.kmAtual() != null && (d.kmAtual() < 0 || d.kmAtual() > 9_999_999)) {
			erros.put("kmAtual", "Km entre 0 e 9.999.999");
		}
		if (d.arCondicionado() == null) {
			erros.put("arCondicionado", "Informe se tem ar-condicionado");
		}
		if (d.acessibilidade() == null) {
			erros.put("acessibilidade", "Informe se tem elevador");
		}
		return erros;
	}

	/** Mensagens de prefixo e placa repetidos na empresa; só cita ônibus da própria empresa (RLS). */
	private Map<String, String> duplicidades(String prefixo, String placa, UUID ignorar) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (prefixo != null && !prefixo.isEmpty()) {
			veiculos.findByPrefixo(prefixo)
				.filter(v -> !v.getId().equals(ignorar))
				.ifPresent(v -> erros.put("prefixo",
						"Já existe o ônibus " + v.getPrefixo() + desativado(v) + ". Use outro prefixo."));
		}
		if (!placa.isEmpty()) {
			veiculos.findByPlaca(placa)
				.filter(v -> !v.getId().equals(ignorar))
				.ifPresent(v -> erros.put("placa", "Essa placa já é do ônibus " + v.getPrefixo() + desativado(v) + "."));
		}
		return erros;
	}

	/** RENAVAM normalizado, nulo para manter o atual; o erro vai para {@code erros} (011c, RN-2). */
	private static String renavam(Crlv crlv, Map<String, String> erros) {
		if (crlv.renavam() == null || crlv.renavam().isBlank()) {
			return null;
		}
		String renavam = RegrasDoCrlv.renavam(crlv.renavam());
		if (renavam == null) {
			erros.put("renavam", RegrasDoCrlv.RENAVAM_INVALIDO);
		}
		return renavam;
	}

	private static String chassi(Crlv crlv, Map<String, String> erros) {
		if (crlv.chassi() == null || crlv.chassi().isBlank()) {
			return null;
		}
		String chassi = RegrasDoCrlv.chassi(crlv.chassi());
		if (chassi == null) {
			erros.put("chassi", RegrasDoCrlv.CHASSI_INVALIDO);
		}
		return chassi;
	}

	/** RENAVAM e chassi repetidos na empresa, contando os desativados (RLS: só cita a própria empresa). */
	private Map<String, String> duplicidadesDoCrlv(String renavam, String chassi, UUID ignorar) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (renavam != null) {
			veiculos.findByRenavam(renavam)
				.filter(v -> !v.getId().equals(ignorar))
				.ifPresent(v -> erros.put("renavam", "Este RENAVAM já é do ônibus " + v.getPrefixo() + desativado(v) + "."));
		}
		if (chassi != null) {
			veiculos.findByChassi(chassi)
				.filter(v -> !v.getId().equals(ignorar))
				.ifPresent(v -> erros.put("chassi", "Este chassi já é do ônibus " + v.getPrefixo() + desativado(v) + "."));
		}
		return erros;
	}

	private static String desativado(Veiculo v) {
		return v.isAtivo() ? "" : " (desativado)";
	}

	static String normalizarPrefixo(String prefixo) {
		return prefixo == null ? "" : prefixo.strip().toUpperCase(Locale.ROOT);
	}

	static String normalizarPlaca(String placa) {
		return placa == null ? "" : placa.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
	}

	private static String vazioComoNulo(String texto) {
		return texto == null || texto.isBlank() ? null : texto.strip();
	}

}
