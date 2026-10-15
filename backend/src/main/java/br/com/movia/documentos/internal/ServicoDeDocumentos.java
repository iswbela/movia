package br.com.movia.documentos.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.LeiturasSensiveis;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.PrazosDosAlertas;
import br.com.movia.documentos.SituacaoDoDocumento;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Documentos dos donos (demanda 011a): linhas por tipo ativo, situação calculada pelas faixas da
 * empresa, informar e renovar com arquivo opcional, e abrir o arquivo (com a leitura registrada nos
 * tipos protegidos). O isolamento entre empresas vem do banco (RLS).
 */
@Service
class ServicoDeDocumentos implements DocumentosDosDonos {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	static final String ENTIDADE = "documento";
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final LocalDate PRIMEIRA_VALIDADE = LocalDate.of(2000, 1, 1);

	private final TiposDeDocumento tipos;
	private final Faixas faixas;
	private final Documentos documentos;
	private final ArquivosAnteriores anteriores;
	private final Armazenamento armazenamento;
	private final RegistroDeHistorico historico;
	private final LeiturasSensiveis leituras;
	private final TransactionTemplate transacao;
	private final Clock relogio;

	ServicoDeDocumentos(TiposDeDocumento tipos, Faixas faixas, Documentos documentos, ArquivosAnteriores anteriores,
			Armazenamento armazenamento,
			RegistroDeHistorico historico, LeiturasSensiveis leituras, TransactionTemplate transacao,
			Optional<Clock> relogio) {
		this.tipos = tipos;
		this.faixas = faixas;
		this.documentos = documentos;
		this.anteriores = anteriores;
		this.armazenamento = armazenamento;
		this.historico = historico;
		this.leituras = leituras;
		this.transacao = transacao;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	@Override
	public LocalDate hoje() {
		return LocalDate.now(relogio.withZone(FUSO));
	}

	@Override
	public List<Linha> listar(DonoTipo donoTipo, UUID donoId) {
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			FaixasDeSeveridade f = faixasDaEmpresa();
			Map<UUID, Documento> porTipo = documentos
				.findByDonoTipoAndDonoIdInAndAtualTrue(donoTipo.codigo(), List.of(donoId))
				.stream()
				.collect(Collectors.toMap(Documento::getTipoId, Function.identity()));
			return tipos.findByDonoTipoAndAtivoTrueOrderByOrdemAscNomeAsc(donoTipo.codigo())
				.stream()
				.map(t -> linha(t, porTipo.get(t.getId()), hoje, f))
				.toList();
		});
	}

	@Override
	public Map<UUID, List<Linha>> listarDeVarios(DonoTipo donoTipo, Collection<UUID> donos) {
		if (donos.isEmpty()) {
			return Map.of();
		}
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			FaixasDeSeveridade f = faixasDaEmpresa();
			List<TipoDeDocumento> ativos = tipos.findByDonoTipoAndAtivoTrueOrderByOrdemAscNomeAsc(donoTipo.codigo());
			Map<UUID, Map<UUID, Documento>> porDono = new HashMap<>();
			for (Documento d : documentos.findByDonoTipoAndDonoIdInAndAtualTrue(donoTipo.codigo(), donos)) {
				porDono.computeIfAbsent(d.getDonoId(), k -> new HashMap<>()).put(d.getTipoId(), d);
			}
			Map<UUID, List<Linha>> resultado = new LinkedHashMap<>();
			for (UUID dono : donos) {
				Map<UUID, Documento> doDono = porDono.getOrDefault(dono, Map.of());
				resultado.put(dono, ativos.stream().map(t -> linha(t, doDono.get(t.getId()), hoje, f)).toList());
			}
			return resultado;
		});
	}

	@Override
	public FaixasDaEmpresa faixas() {
		return transacao.execute(s -> {
			FaixasDeSeveridade f = faixasDaEmpresa();
			return new FaixasDaEmpresa(f.getCriticoDias(), f.getAtencaoDias());
		});
	}

	@Override
	public Map<UUID, SituacaoDocumental> situacoes(DonoTipo donoTipo, Collection<UUID> donos, LocalDate data) {
		if (donos.isEmpty()) {
			return Map.of();
		}
		return transacao.execute(s -> {
			List<TipoDeDocumento> obrigatorios = tipos.findByDonoTipoAndAtivoTrueOrderByOrdemAscNomeAsc(donoTipo.codigo())
				.stream()
				.filter(TipoDeDocumento::isObrigatorio)
				.toList();
			Map<UUID, Map<UUID, Documento>> porDono = new HashMap<>();
			for (Documento d : documentos.findByDonoTipoAndDonoIdInAndAtualTrue(donoTipo.codigo(), donos)) {
				porDono.computeIfAbsent(d.getDonoId(), k -> new HashMap<>()).put(d.getTipoId(), d);
			}
			Map<UUID, SituacaoDocumental> resultado = new LinkedHashMap<>();
			for (UUID dono : donos) {
				resultado.put(dono, situacao(obrigatorios, porDono.getOrDefault(dono, Map.of()), data));
			}
			return resultado;
		});
	}

	/**
	 * Documento de tipo ativo que pede atenção numa data (019a, RN-5; 016a, RN-1 e RN-2): vencido,
	 * crítico, atenção ou, para tipo obrigatório sem documento, sem data ({@code validade} e
	 * {@code dias} nulos). {@code tipoId} e {@code documentoId} (nulo no "sem data") abrem o modal da
	 * renovação direto da linha da tela de Alertas (033a, RN-8); {@code documentoId} também é a fonte
	 * da pendência de prazo (017b).
	 */
	record Alerta(UUID donoId, String tipo, boolean obrigatorio, LocalDate validade, SituacaoDoDocumento situacao,
			Long dias, UUID tipoId, UUID documentoId) {
	}

	/** Os alertas dos donos e as faixas da empresa usadas no cálculo, lidos na mesma transação. */
	record AlertasComFaixas(List<Alerta> alertas, int criticoDias, int atencaoDias) {
	}

	/**
	 * Documentos atuais dos donos, de tipos ativos (obrigatórios ou não), vencidos, críticos ou em
	 * atenção na data, pelas faixas da empresa, e os tipos obrigatórios sem documento ("sem data").
	 * "Em dia" não entra.
	 */
	AlertasComFaixas alertas(DonoTipo donoTipo, Collection<UUID> donos, LocalDate data) {
		return transacao.execute(s -> {
			FaixasDeSeveridade f = faixasDaEmpresa();
			if (donos.isEmpty()) {
				return new AlertasComFaixas(List.of(), f.getCriticoDias(), f.getAtencaoDias());
			}
			List<TipoDeDocumento> tiposAtivos = tipos.findByDonoTipoAndAtivoTrueOrderByOrdemAscNomeAsc(donoTipo.codigo());
			Map<UUID, TipoDeDocumento> ativos = tiposAtivos.stream()
				.collect(Collectors.toMap(TipoDeDocumento::getId, Function.identity()));
			List<Alerta> lista = new ArrayList<>();
			Map<UUID, java.util.Set<UUID>> comDocumento = new HashMap<>();
			for (Documento d : documentos.findByDonoTipoAndDonoIdInAndAtualTrue(donoTipo.codigo(), donos)) {
				comDocumento.computeIfAbsent(d.getDonoId(), k -> new java.util.HashSet<>()).add(d.getTipoId());
				TipoDeDocumento t = ativos.get(d.getTipoId());
				if (t == null) {
					continue;
				}
				SituacaoDoDocumento situacao = CalculoDaSituacao.situacao(d.getValidade(), data, f);
				if (situacao == SituacaoDoDocumento.VENCIDO || situacao == SituacaoDoDocumento.CRITICO
						|| situacao == SituacaoDoDocumento.ATENCAO) {
					lista.add(new Alerta(d.getDonoId(), t.getNome(), t.isObrigatorio(), d.getValidade(), situacao,
							CalculoDaSituacao.dias(d.getValidade(), data), t.getId(), d.getId()));
				}
			}
			for (UUID dono : donos) {
				java.util.Set<UUID> tem = comDocumento.getOrDefault(dono, java.util.Set.of());
				for (TipoDeDocumento t : tiposAtivos) {
					if (t.isObrigatorio() && !tem.contains(t.getId())) {
						lista.add(new Alerta(dono, t.getNome(), true, null, SituacaoDoDocumento.SEM_DATA, null, t.getId(),
								null));
					}
				}
			}
			return new AlertasComFaixas(lista, f.getCriticoDias(), f.getAtencaoDias());
		});
	}

	/**
	 * Por que o documento de uma pendência de prazo saiu da janela (017b, RN-9): renovado (deixou de ser o
	 * atual), tipo desativado ou, continuando o atual, em dia. O de outra empresa não é encontrado (RLS).
	 */
	PrazosDosAlertas.Saida saida(UUID documentoId) {
		return transacao.execute(s -> {
			Optional<Documento> lido = documentos.findById(documentoId);
			if (lido.isEmpty()) {
				return new PrazosDosAlertas.Saida(true, "Documento não encontrado.");
			}
			Documento d = lido.get();
			Optional<TipoDeDocumento> tipo = tipos.findById(d.getTipoId());
			if (tipo.isEmpty() || !tipo.get().isAtivo()) {
				return new PrazosDosAlertas.Saida(true, "Tipo de documento desativado.");
			}
			if (!d.isAtual()) {
				String nova = documentos
					.findByDonoTipoAndDonoIdAndTipoIdAndAtualTrue(d.getDonoTipo(), d.getDonoId(), d.getTipoId())
					.map(n -> "nova validade " + DATA.format(n.getValidade()))
					.orElse("nova validade sem data");
				return new PrazosDosAlertas.Saida(false, "Documento renovado: " + nova + ".");
			}
			return new PrazosDosAlertas.Saida(false,
					"O documento está em dia: validade " + DATA.format(d.getValidade()) + ".");
		});
	}

	@Override
	public Registrado registrar(Registro r) {
		ConferenciaDoArquivo.ArquivoConferido arquivo = r.arquivo() == null ? null
				: ConferenciaDoArquivo.conferir(r.arquivo());
		LocalDate hoje = hoje();
		try {
			return transacao.execute(s -> {
				TipoDeDocumento tipo = tipos.findById(r.tipoId())
					.filter(t -> t.isAtivo() && t.getDonoTipo().equals(r.donoTipo().codigo()))
					.orElseThrow(() -> ProblemaDosDocumentos.naoEncontrado("Tipo de documento não encontrado."));
				Optional<Documento> atual = documentos.findByDonoTipoAndDonoIdAndTipoIdAndAtualTrue(
						r.donoTipo().codigo(), r.donoId(), tipo.getId());
				if (!Objects.equals(atual.map(Documento::getId).orElse(null), r.documentoAtual())) {
					throw ProblemaDosDocumentos.conflito();
				}
				LocalDate validade = validar(r.validade(), atual.map(Documento::getValidade).orElse(null), hoje);
				UUID empresa = EmpresaContexto.atual().orElseThrow();
				Documento novo = new Documento(empresa, r.donoTipo().codigo(), r.donoId(), tipo.getId(), validade);
				if (arquivo != null) {
					// Chave gerada aqui, nunca vinda da requisição: empresa + id aleatório, sem dado pessoal.
					String chave = empresa + "/" + UUID.randomUUID();
					armazenamento.guardar(chave, arquivo.tipo(), arquivo.conteudo());
					novo.anexar(chave, arquivo.nome(), arquivo.tipo(), arquivo.conteudo().length);
				}
				atual.ifPresent(d -> d.substituir(Instant.now(relogio)));
				documentos.flush();
				documentos.saveAndFlush(novo);
				historico.registrar(r.entidadeDoHistorico(), r.donoId(), Operacao.ALTERACAO,
						alteracoes(atual.orElse(null), novo, tipo), Map.of("documento", tipo.getNome(), "documentoId",
								novo.getId().toString()));
				SituacaoDocumental situacao = situacoes(r.donoTipo(), List.of(r.donoId()), hoje).get(r.donoId());
				return new Registrado(linha(tipo, novo, hoje, faixasDaEmpresa()), atual.isPresent(), situacao);
			});
		}
		catch (ObjectOptimisticLockingFailureException | DataIntegrityViolationException corrida) {
			// Outra pessoa renovou ou informou o mesmo documento ao mesmo tempo (RN-24).
			throw ProblemaDosDocumentos.conflito();
		}
	}

	@Override
	public ArquivoAberto abrir(DonoTipo donoTipo, UUID donoId, UUID documentoId) {
		return transacao.execute(s -> {
			Documento doc = documentos.findById(documentoId)
				.filter(d -> d.getDonoTipo().equals(donoTipo.codigo()) && d.getDonoId().equals(donoId)
						&& d.temArquivo())
				.orElseThrow(() -> ProblemaDosDocumentos.naoEncontrado("Arquivo não encontrado."));
			TipoDeDocumento tipo = tipos.findById(doc.getTipoId()).orElseThrow();
			if (tipo.isAberturaRegistrada()) {
				// Falha fechada: a leitura é gravada antes de o arquivo sair (ADR-020).
				leituras.registrar(ENTIDADE, doc.getId(), "arquivo");
			}
			byte[] conteudo;
			try {
				conteudo = armazenamento.ler(doc.getArquivoChave());
			}
			catch (Armazenamento.Indisponivel erro) {
				// A leitura registrada volta junto: o arquivo não saiu.
				throw ProblemaDosDocumentos.arquivoIndisponivel();
			}
			// Tipo protegido: o nome original não sai nem no cabeçalho da resposta (RN-15).
			String nome = tipo.isAberturaRegistrada() ? nomeGenerico(doc.getArquivoTipo()) : doc.getArquivoNome();
			return new ArquivoAberto(nome, doc.getArquivoTipo(), conteudo);
		});
	}

	private static String nomeGenerico(String tipoDoArquivo) {
		return switch (tipoDoArquivo) {
			case "image/jpeg" -> "documento.jpg";
			case "image/png" -> "documento.png";
			default -> "documento.pdf";
		};
	}

	@Override
	public List<Linha> modelo(DonoTipo donoTipo) {
		return transacao.execute(s -> tipos.findByDonoTipoAndAtivoTrueOrderByOrdemAscNomeAsc(donoTipo.codigo())
			.stream()
			.map(t -> linha(t, null, null, null))
			.toList());
	}

	@Override
	public int aplicarNoCadastro(DonoTipo donoTipo, UUID donoId, String entidadeDoHistorico,
			List<LinhaDoCadastro> linhas) {
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			Map<UUID, TipoDeDocumento> ativos = tipos.findByDonoTipoAndAtivoTrueOrderByOrdemAscNomeAsc(donoTipo.codigo())
				.stream()
				.collect(Collectors.toMap(TipoDeDocumento::getId, Function.identity()));
			Map<UUID, Documento> atuais = documentos
				.findByDonoTipoAndDonoIdInAndAtualTrue(donoTipo.codigo(), List.of(donoId))
				.stream()
				.collect(Collectors.toMap(Documento::getTipoId, Function.identity()));

			// 1. Confere tudo antes de mudar qualquer coisa: a tela estava atualizada? os campos valem?
			Map<String, String> erros = new LinkedHashMap<>();
			List<Mudanca> mudancas = new ArrayList<>();
			for (LinhaDoCadastro l : linhas) {
				TipoDeDocumento tipo = ativos.get(l.tipoId());
				if (tipo == null) {
					throw ProblemaDosDocumentos.naoEncontrado("Tipo de documento não encontrado.");
				}
				Documento atual = atuais.get(tipo.getId());
				if (!Objects.equals(atual == null ? null : atual.getId(), l.documentoAtual())
						|| (atual != null && !Objects.equals(atual.getVersao(), l.versao()))) {
					throw new DocumentoAlteradoPorOutraPessoa();
				}
				Mudanca m = conferirLinha(l, tipo, atual, hoje, erros);
				if (m != null) {
					mudancas.add(m);
				}
			}
			if (!erros.isEmpty()) {
				throw ProblemaDosDocumentos.campos(erros);
			}

			// 2. Grava: arquivos no storage, documentos no banco e uma entrada por documento no histórico.
			UUID empresa = EmpresaContexto.atual().orElseThrow();
			int linhasNoHistorico = 0;
			for (Mudanca m : mudancas) {
				List<Alteracao> alteracoes = new ArrayList<>();
				Map<String, String> detalhe = new LinkedHashMap<>();
				detalhe.put("documento", m.tipo().getNome());
				Documento doc = m.atual();
				if (doc == null) {
					doc = new Documento(empresa, donoTipo.codigo(), donoId, m.tipo().getId(), m.validade());
					alteracoes.add(new Alteracao("validade", null, m.validade().toString(), false));
				}
				else if (!doc.getValidade().equals(m.validade())) {
					alteracoes.add(new Alteracao("validade", doc.getValidade().toString(), m.validade().toString(), false));
					detalhe.put("acao", "correcao");
					doc.corrigir(m.validade());
				}
				if (m.arquivo() != null) {
					boolean substituido = doc.temArquivo();
					String nomeAnterior = doc.getArquivoNome();
					if (substituido) {
						anteriores.save(new ArquivoAnterior(doc, Instant.now(relogio)));
					}
					String chave = empresa + "/" + UUID.randomUUID();
					armazenamento.guardar(chave, m.arquivo().tipo(), m.arquivo().conteudo());
					doc.anexar(chave, m.arquivo().nome(), m.arquivo().tipo(), m.arquivo().conteudo().length);
					alteracoes.add(m.tipo().isAberturaRegistrada() ? new Alteracao("arquivo", null, null, true)
							: new Alteracao("arquivo", substituido ? nomeAnterior : null, m.arquivo().nome(), false));
					detalhe.put("arquivo", substituido ? "substituido" : "anexado");
				}
				documentos.saveAndFlush(doc);
				detalhe.put("documentoId", doc.getId().toString());
				historico.registrar(entidadeDoHistorico, donoId, Operacao.ALTERACAO, alteracoes, detalhe);
				linhasNoHistorico += alteracoes.size();
			}
			return linhasNoHistorico;
		});
	}

	/** O que muda numa linha do painel, já conferido. */
	private record Mudanca(TipoDeDocumento tipo, Documento atual, LocalDate validade,
			ConferenciaDoArquivo.ArquivoConferido arquivo) {
	}

	/** Confere uma linha do painel (011c, RN-9): devolve o que muda, ou nulo se nada muda. */
	private static Mudanca conferirLinha(LinhaDoCadastro l, TipoDeDocumento tipo, Documento atual, LocalDate hoje,
			Map<String, String> erros) {
		String campo = "documentos." + tipo.getId() + ".";
		boolean semValidade = l.validade() == null || l.validade().isBlank();
		ConferenciaDoArquivo.ArquivoConferido arquivo = null;
		if (l.arquivo() != null) {
			try {
				arquivo = ConferenciaDoArquivo.conferir(l.arquivo());
			}
			catch (ProblemaDosDocumentos recusado) {
				erros.put(campo + "arquivo", recusado.erros().get("arquivo"));
			}
		}
		if (semValidade) {
			if (atual != null) {
				erros.put(campo + "validade", "Informe a validade. Um documento informado não volta a ficar sem data.");
			}
			else if (l.arquivo() != null) {
				erros.put(campo + "validade", "Informe a validade para anexar o arquivo.");
			}
			return null;
		}
		LocalDate validade;
		try {
			validade = validarNoCadastro(l.validade(), hoje);
		}
		catch (ProblemaDosDocumentos recusado) {
			erros.put(campo + "validade", recusado.erros().get("validade"));
			return null;
		}
		boolean mudaValidade = atual == null || !atual.getValidade().equals(validade);
		if (!mudaValidade && arquivo == null) {
			return null;
		}
		return new Mudanca(tipo, atual, validade, arquivo);
	}

	/** Validade informada ou corrigida no painel: data já passada vale (fica vencido), na faixa da 011a. */
	private static LocalDate validarNoCadastro(String texto, LocalDate hoje) {
		LocalDate validade;
		try {
			validade = LocalDate.parse(texto.strip());
		}
		catch (DateTimeParseException invalida) {
			throw ProblemaDosDocumentos.campo("validade", "Informe uma data válida (dd/mm/aaaa)");
		}
		if (validade.isBefore(PRIMEIRA_VALIDADE)) {
			throw ProblemaDosDocumentos.campo("validade", "A validade precisa ser a partir de 01/01/2000.");
		}
		LocalDate maxima = hoje.plusYears(10);
		if (validade.isAfter(maxima)) {
			throw ProblemaDosDocumentos.campo("validade", "A validade pode ser no máximo " + DATA.format(maxima) + ".");
		}
		return validade;
	}

	private FaixasDeSeveridade faixasDaEmpresa() {
		return EmpresaContexto.atual().flatMap(faixas::findById).orElse(FaixasDeSeveridade.PADRAO);
	}

	private static Linha linha(TipoDeDocumento t, Documento d, LocalDate hoje, FaixasDeSeveridade f) {
		if (d == null) {
			return new Linha(t.getId(), t.getNome(), t.isObrigatorio(), t.isAberturaRegistrada(), null, null,
					SituacaoDoDocumento.SEM_DATA, null, false, null, null);
		}
		return new Linha(t.getId(), t.getNome(), t.isObrigatorio(), t.isAberturaRegistrada(), d.getId(),
				d.getValidade(), CalculoDaSituacao.situacao(d.getValidade(), hoje, f),
				CalculoDaSituacao.dias(d.getValidade(), hoje), d.temArquivo(),
				t.isAberturaRegistrada() ? null : d.getArquivoNome(), d.getVersao());
	}

	private static SituacaoDocumental situacao(List<TipoDeDocumento> obrigatorios, Map<UUID, Documento> atuais,
			LocalDate data) {
		List<Vencido> vencidos = new ArrayList<>();
		List<String> semData = new ArrayList<>();
		for (TipoDeDocumento t : obrigatorios) {
			Documento d = atuais.get(t.getId());
			if (d == null) {
				semData.add(t.getNome());
			}
			else if (d.getValidade().isBefore(data)) {
				vencidos.add(new Vencido(t.getNome(), d.getValidade(), t.isAberturaRegistrada()));
			}
		}
		vencidos.sort(Comparator.comparing(Vencido::validade));
		return new SituacaoDocumental(!vencidos.isEmpty(), List.copyOf(vencidos), List.copyOf(semData));
	}

	/** Validade da renovação ou do primeiro registro (RN-20 da 011a), com as mensagens da tela. */
	private static LocalDate validar(String texto, LocalDate atual, LocalDate hoje) {
		LocalDate validade;
		try {
			validade = texto == null ? null : LocalDate.parse(texto.strip());
		}
		catch (DateTimeParseException invalida) {
			validade = null;
		}
		if (validade == null) {
			throw ProblemaDosDocumentos.campo("validade", "Informe uma data válida (dd/mm/aaaa)");
		}
		if (atual != null && !validade.isAfter(hoje)) {
			throw ProblemaDosDocumentos.campo("validade",
					"A nova validade precisa ser depois de hoje (" + DATA.format(hoje) + ").");
		}
		if (atual != null && !validade.isAfter(atual)) {
			throw ProblemaDosDocumentos.campo("validade",
					"A nova validade precisa ser depois da validade atual (" + DATA.format(atual) + ").");
		}
		if (validade.isBefore(PRIMEIRA_VALIDADE)) {
			throw ProblemaDosDocumentos.campo("validade", "A validade precisa ser a partir de 01/01/2000.");
		}
		LocalDate maxima = hoje.plusYears(10);
		if (validade.isAfter(maxima)) {
			throw ProblemaDosDocumentos.campo("validade", "A validade pode ser no máximo " + DATA.format(maxima) + ".");
		}
		return validade;
	}

	/**
	 * Entrada no histórico do dono (RN-29): a validade antes → depois e, se houver, que o arquivo foi
	 * anexado. O nome do arquivo de tipo protegido é sensível e não vai para o histórico.
	 */
	private static List<Alteracao> alteracoes(Documento atual, Documento novo, TipoDeDocumento tipo) {
		List<Alteracao> lista = new ArrayList<>();
		lista.add(new Alteracao("validade", atual == null ? null : atual.getValidade().toString(),
				novo.getValidade().toString(), false));
		if (novo.temArquivo()) {
			lista.add(tipo.isAberturaRegistrada() ? new Alteracao("arquivo", null, null, true)
					: new Alteracao("arquivo", null, novo.getArquivoNome(), false));
		}
		return lista;
	}

}
