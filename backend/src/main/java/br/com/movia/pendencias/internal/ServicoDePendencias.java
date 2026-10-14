package br.com.movia.pendencias.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.pendencias.AvisosDasOcorrencias;
import br.com.movia.pendencias.AvisosDeProblema;
import br.com.movia.pendencias.ProblemasQueImpedemRodar;

/**
 * As pendências (demanda 016b): avisar um problema, ler, assumir, trocar o responsável e o histórico,
 * cada ação numa transação na empresa do contexto (o RLS isola as empresas). Prefixo, tipo e nome do
 * alvo e as viagens de hoje vêm por junção no banco, sem depender da frota, dos motoristas nem da
 * escala. A pendência é gravada com SQL, então o histórico sai explicitamente pelo
 * {@link RegistroDeHistorico} (ADR-019), na mesma transação: falhou um, nada é gravado (CA-17).
 *
 * <p>A manutenção só vê e só avisa pendências de ônibus: a de motorista responde 404 para ela (RN-15).
 *
 * <p>Demanda 016c: dar como resolvida e cancelar (RN-8 a RN-10), a ligação com a ocorrência e a OS
 * (RN-11 a RN-15) e a API pública para a "Solução sugerida" ({@link AvisosDeProblema}) e para as
 * Ocorrências ({@link AvisosDasOcorrencias}).
 *
 * <p>Demanda 017b: as pendências de prazo (abertas e encerradas pela {@link ConferenciaDePrazos}) usam o mesmo
 * painel, "Assumir" e "Trocar responsável", mas ficam fora de "Precisa de você agora", dos avisos em Alertas e
 * do aviso repetido, e recusam resolver, cancelar e a solução sugerida (409): elas se encerram pela fonte.
 */
@Service
class ServicoDePendencias implements ProblemasQueImpedemRodar, AvisosDeProblema, AvisosDasOcorrencias {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** Entidade da pendência no histórico (003). */
	static final String ENTIDADE = "pendencia";
	static final int OBSERVACAO_MAXIMA = 500;

	static final String ESCOLHA_A_CATEGORIA = "Escolha o que aconteceu.";
	static final String ESCOLHA_O_ALVO = "Escolha o ônibus ou o motorista.";
	static final String SO_UM_ALVO = "Escolha só um ônibus ou um motorista.";
	static final String SO_ONIBUS = "Para este problema, escolha um ônibus.";
	static final String SO_MOTORISTA = "Para este problema, escolha um motorista.";
	static final String ONIBUS_DESATIVADO = "Este ônibus está desativado.";
	static final String MOTORISTA_DESATIVADO = "Este motorista está desativado.";
	static final String RESPONDA_SE_RODA = "Responda se dá para rodar.";
	static final String ATE_500 = "Use até 500 caracteres.";
	static final String PRAZO_NO_PASSADO = "O prazo precisa ser depois de agora.";
	static final String PRAZO_INVALIDO = "Informe o dia e a hora do prazo.";
	static final String ESCOLHA_QUEM_CUIDA = "Escolha quem cuida.";
	static final String PESSOA_SEM_O_PAPEL = "Escolha uma pessoa da equipe com esse papel.";
	static final String CONTE_O_QUE_FOI_FEITO = "Conte o que foi feito.";
	static final String DE_3_A_300 = "Use de 3 a 300 caracteres.";
	static final int ENCERRAMENTO_MINIMO = 3;
	static final int ENCERRAMENTO_MAXIMO = 300;
	/** 017b, RN-13: o prazo se encerra pela fonte, nunca à mão. */
	static final String PRAZO_SE_ENCERRA_SOZINHO =
			"Este prazo se encerra sozinho quando o documento é renovado ou a preventiva é feita.";
	/** Quem encerra o prazo na conferência (017b, RN-13): "Encerrado pelo sistema". */
	static final String SISTEMA = "Sistema";

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final DateTimeFormatter PRAZO_GRAVADO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm");

	/**
	 * O ônibus ou o motorista da pendência.
	 * @param tipo {@code veiculo} ou {@code motorista}
	 * @param rotulo "micro 1014" ou "Thiago Santos"
	 * @param tipoDoVeiculo {@code onibus}, {@code micro} ou {@code van}; nulo no motorista
	 */
	record Alvo(String tipo, UUID id, String rotulo, String tipoDoVeiculo, String prefixo, boolean ativo) {

		boolean motorista() {
			return "motorista".equals(tipo);
		}

	}

	/**
	 * Quem cuida (RN-6).
	 * @param papel código do perfil ({@code manutencao}, {@code trafego}, …)
	 * @param pessoa nome da pessoa; nulo quando é só o papel
	 * @param rotulo "Oficina", "Tráfego · Júlio Ramos"
	 */
	record Responsavel(String papel, UUID pessoaId, String pessoa, String rotulo) {
	}

	/**
	 * A pendência como o painel mostra (RN-9).
	 * @param nomeDaCategoria "Pneu furado"; no prazo, "Documento" ou "Preventiva"
	 * @param avisadaPor nula no prazo, aberto pelo sistema (017b, RN-10)
	 * @param podeAssumir falso para quem já é a pessoa responsável numa pendência em andamento
	 * @param fonte o documento ou o item do plano do prazo (017b); nula no problema
	 */
	record Pendencia(UUID id, String tipo, String origem, String categoria, String nomeDaCategoria, Alvo alvo,
			boolean impedeRodar, String observacao, Responsavel responsavel, Instant prazo, String status,
			String avisadaPor, Instant avisadaEm, int versao, boolean podeAssumir, OcorrenciaLigada ocorrencia,
			Conserto os, Encerramento encerramento, boolean solucaoAplicada, Fonte fonte) {

		boolean aberta() {
			return "aberta".equals(status) || "em_andamento".equals(status);
		}

		boolean deTipoPrazo() {
			return "prazo".equals(tipo);
		}

	}

	/**
	 * A fonte de uma pendência de prazo (017b, RN-10 e RN-13).
	 * @param categoria {@code documento} ou {@code preventiva}
	 * @param nome o tipo do documento ("Seguro APP/RC", com "(opcional)" quando não é obrigatório) ou o item
	 *        do plano ("Alinhamento e balanceamento")
	 * @param titulo o texto da linha de Alertas: "Seguro APP/RC — ônibus 1003"
	 */
	record Fonte(String categoria, UUID id, String nome, String titulo) {
	}

	/**
	 * A ocorrência ligada (016c, RN-11 e RN-14).
	 * @param numero "OC-0405"
	 * @param tipo {@code quebra}, {@code acidente}, …
	 * @param linha código da linha da viagem da ocorrência; nulo sem viagem
	 * @param prefixo o ônibus da ocorrência; nulo sem ônibus
	 */
	record OcorrenciaLigada(UUID id, String numero, String tipo, Instant dataHora, String linha, String prefixo) {
	}

	/**
	 * Quem deu como resolvida ou cancelou, quando e o texto (016c, RN-10).
	 * @param texto "O que foi feito?" na resolvida; o motivo na cancelada
	 */
	record Encerramento(String por, Instant em, String texto) {
	}

	/** "Dar como resolvido": o aviso e a mensagem da RN-8. */
	record Resolvida(Pendencia pendencia, String mensagem) {
	}

	/**
	 * O que o modal "Avisar um problema" envia (RN-3 a RN-6).
	 * @param eu "Eu": a pessoa da sessão, com o papel do perfil dela
	 * @param prazo dia e hora em São Paulo ({@code 2026-10-06T12:15}); nulo ou vazio sem prazo
	 */
	record Aviso(String categoria, UUID veiculoId, UUID motoristaId, Boolean impedeRodar, String observacao,
			String papel, UUID pessoaId, Boolean eu, String prazo) {
	}

	/** "Trocar responsável" (RN-9 e RN-10), com a versão que a tela mostrava. */
	record Troca(Integer versao, String papel, UUID pessoaId, Boolean eu, String prazo) {
	}

	/**
	 * Uma opção do passo 2 (RN-4).
	 * @param rotulo "micro 1014" ou "Thiago Santos"
	 * @param temViagemHoje tem viagem programada ou em andamento hoje: vem primeiro
	 */
	record OpcaoDeAlvo(String tipo, UUID id, String rotulo, String tipoDoVeiculo, boolean temViagemHoje) {
	}

	/** Uma pessoa para "Outra pessoa" (RN-6). @param perfil o código do perfil dela na empresa */
	record PessoaDaEquipe(UUID id, String nome, String perfil) {
	}

	/** O aviso aberto igual (RN-8), com o texto pronto. */
	record Repetido(UUID id, String texto) {
	}

	/** A linha gravada, travada ou só lida, com o que as regras precisam. */
	private record Lida(Pendencia pendencia, UUID responsavelId) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final RegistroDeHistorico registro;
	private final HistoricoDeRegistros historico;
	private final Clock relogio;

	ServicoDePendencias(JdbcClient jdbc, TransactionTemplate transacao, RegistroDeHistorico registro,
			HistoricoDeRegistros historico, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.registro = registro;
		this.historico = historico;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	// --- Avisar (RN-3 a RN-8) ---

	Pendencia avisar(Aviso aviso) {
		UsuarioLogado quem = sessao();
		return transacao.execute(s -> {
			Map<String, String> erros = new LinkedHashMap<>();
			Categoria categoria = aviso.categoria() == null ? null : Categoria.doCodigo(aviso.categoria()).orElse(null);
			if (categoria == null) {
				erros.put("categoria", ESCOLHA_A_CATEGORIA);
			}

			Alvo alvo = null;
			if (aviso.veiculoId() == null && aviso.motoristaId() == null) {
				erros.put("alvo", ESCOLHA_O_ALVO);
			}
			else if (aviso.veiculoId() != null && aviso.motoristaId() != null) {
				erros.put("alvo", SO_UM_ALVO);
			}
			else {
				boolean motorista = aviso.motoristaId() != null;
				if (motorista && manutencao(quem)) {
					throw ProblemaDasPendencias.alvoNaoEncontrado();
				}
				alvo = (motorista ? motorista(aviso.motoristaId()) : veiculo(aviso.veiculoId()))
					.orElseThrow(ProblemaDasPendencias::alvoNaoEncontrado);
				if (categoria != null && motorista && !categoria.alvo.aceitaMotorista()) {
					erros.put("alvo", SO_ONIBUS);
				}
				else if (categoria != null && !motorista && !categoria.alvo.aceitaVeiculo()) {
					erros.put("alvo", SO_MOTORISTA);
				}
				else if (!alvo.ativo()) {
					erros.put("alvo", motorista ? MOTORISTA_DESATIVADO : ONIBUS_DESATIVADO);
				}
			}

			// "Motorista faltou" não pergunta: ele não dirige (RN-5).
			Boolean impedeRodar = categoria == Categoria.MOTORISTA_FALTOU ? Boolean.TRUE : aviso.impedeRodar();
			if (impedeRodar == null) {
				erros.put("impedeRodar", RESPONDA_SE_RODA);
			}
			String observacao = aviso.observacao() == null || aviso.observacao().isBlank() ? null
					: aviso.observacao().strip();
			if (observacao != null && observacao.length() > OBSERVACAO_MAXIMA) {
				erros.put("observacao", ATE_500);
			}
			Instant prazo = prazo(aviso.prazo(), null, erros);
			Responsavel responsavel = responsavel(aviso.papel(), aviso.pessoaId(), aviso.eu(), quem, erros);
			if (!erros.isEmpty()) {
				throw ProblemaDasPendencias.camposInvalidos(erros);
			}

			UUID id = UUID.randomUUID();
			Instant agora = relogio.instant();
			String status = responsavel.pessoaId() != null ? "em_andamento" : "aberta";
			jdbc.sql("""
					insert into movia.pendencia (id, empresa_id, tipo, origem, categoria, veiculo_id, motorista_id,
					    impede_rodar, observacao, responsavel_papel, responsavel_id, responsavel_nome, prazo, status,
					    avisada_por, avisada_por_nome, avisada_em, versao)
					values (?, movia.empresa_atual(), 'problema', 'manual', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)""")
				.param(id)
				.param(categoria.codigo)
				.param(alvo.motorista() ? null : alvo.id())
				.param(alvo.motorista() ? alvo.id() : null)
				.param(impedeRodar)
				.param(observacao)
				.param(responsavel.papel())
				.param(responsavel.pessoaId())
				.param(responsavel.pessoa())
				.param(offset(prazo))
				.param(status)
				.param(quem.usuarioId())
				.param(quem.nome())
				.param(offset(agora))
				.update();

			List<Alteracao> alteracoes = new ArrayList<>();
			alteracoes.add(alteracao("categoria", null, categoria.codigo));
			alteracoes.add(alteracao("alvo", null, alvo.rotulo()));
			alteracoes.add(alteracao("impedeRodar", null, String.valueOf(impedeRodar)));
			alteracoes.add(alteracao("responsavel", null, responsavel.rotulo()));
			alteracoes.add(alteracao("prazo", null, prazoGravado(prazo)));
			alteracoes.add(alteracao("status", null, status));
			if (observacao != null) {
				alteracoes.add(alteracao("observacao", null, observacao));
			}
			registro.registrar(ENTIDADE, id, Operacao.CRIACAO, alteracoes, Map.of("categoria", categoria.codigo));
			return ler(id, quem).pendencia();
		});
	}

	// --- Painel (RN-9 e RN-10) ---

	Pendencia buscar(UUID id) {
		UsuarioLogado quem = sessao();
		return transacao.execute(s -> ler(id, quem).pendencia());
	}

	/** "Assumir": a pessoa da sessão, com o papel do perfil dela, e Em andamento (RN-9). */
	Pendencia assumir(UUID id, Integer versao) {
		UsuarioLogado quem = sessao();
		return transacao.execute(s -> {
			Lida lida = travar(id, versao, quem);
			Papel papel = papelDaSessao(quem);
			Responsavel novo = new Responsavel(papel.codigo, quem.usuarioId(), quem.nome(),
					Papel.rotulo(papel.codigo, quem.nome()));
			return gravarResponsavel(lida, novo, lida.pendencia().prazo(), quem);
		});
	}

	/** "Trocar responsável", com o prazo (RN-9 e RN-10). */
	Pendencia trocar(UUID id, Troca troca) {
		UsuarioLogado quem = sessao();
		return transacao.execute(s -> {
			Lida lida = travar(id, troca.versao(), quem);
			Map<String, String> erros = new LinkedHashMap<>();
			Instant prazo = prazo(troca.prazo(), lida.pendencia().prazo(), erros);
			Responsavel novo = responsavel(troca.papel(), troca.pessoaId(), troca.eu(), quem, erros);
			if (!erros.isEmpty()) {
				throw ProblemaDasPendencias.camposInvalidos(erros);
			}
			return gravarResponsavel(lida, novo, prazo, quem);
		});
	}

	/** RN-16: do mais recente para o mais antigo; 404 para a pendência que a sessão não vê. */
	HistoricoDeRegistros.Pagina historico(UUID id, int pagina, int tamanho) {
		UsuarioLogado quem = sessao();
		return transacao.execute(s -> {
			ler(id, quem);
			return historico.consultarAlteracoes(ENTIDADE, id, pagina, tamanho);
		});
	}

	// --- Resolver e cancelar (016c, RN-8 a RN-10) ---

	/**
	 * "Dar como resolvido" (RN-8): Resolvida, com quem, quando e o que foi feito; o aviso deixa de impedir
	 * rodar. Com a OS ligada ainda em andamento, a mensagem lembra que o ônibus continua na oficina.
	 */
	Resolvida resolver(UUID id, String informado) {
		UsuarioLogado quem = sessao();
		String texto = informado == null || informado.isBlank() ? null : informado.strip();
		if (texto == null) {
			throw ProblemaDasPendencias.camposInvalidos(Map.of("texto", CONTE_O_QUE_FOI_FEITO));
		}
		return transacao.execute(s -> {
			Lida lida = travar(id, quem);
			recusarPrazo(lida.pendencia());
			if (texto.length() < ENCERRAMENTO_MINIMO || texto.length() > ENCERRAMENTO_MAXIMO) {
				throw ProblemaDasPendencias.camposInvalidos(Map.of("texto", DE_3_A_300));
			}
			Pendencia atual = lida.pendencia();
			encerrar(atual, "resolvida", texto, quem);
			registro.registrar(ENTIDADE, atual.id(), Operacao.ALTERACAO,
					List.of(alteracao("status", atual.status(), "resolvida"), alteracao("resolucao", null, texto)),
					Map.of("categoria", atual.categoria(), "acao", "resolvida"));
			Pendencia nova = ler(id, quem).pendencia();
			Conserto os = nova.os();
			String mensagem = os != null && os.emAndamento() && !nova.alvo().motorista()
					? "Aviso resolvido. O " + nova.alvo().rotulo() + " continua na oficina até a " + os.numero()
							+ " ser concluída."
					: "Aviso resolvido.";
			return new Resolvida(nova, mensagem);
		});
	}

	/**
	 * "Cancelar aviso" (RN-9): Cancelada, com o motivo (obrigatório, pelo mecanismo da 003). Trocas e OS já
	 * feitas pelo "Resolver agora" continuam valendo.
	 */
	Pendencia cancelar(UUID id, String informado) {
		UsuarioLogado quem = sessao();
		String motivo = Auditoria.exigirMotivo(informado);
		return transacao.execute(s -> {
			Lida lida = travar(id, quem);
			recusarPrazo(lida.pendencia());
			if (motivo.length() < ENCERRAMENTO_MINIMO || motivo.length() > ENCERRAMENTO_MAXIMO) {
				throw ProblemaDasPendencias.camposInvalidos(Map.of("motivo", DE_3_A_300));
			}
			Pendencia atual = lida.pendencia();
			encerrar(atual, "cancelada", motivo, quem);
			registro.registrar(ENTIDADE, atual.id(), Operacao.CANCELAMENTO,
					List.of(alteracao("status", atual.status(), "cancelada")),
					Map.of("categoria", atual.categoria(), "acao", "cancelada"), motivo);
			return ler(id, quem).pendencia();
		});
	}

	private void encerrar(Pendencia atual, String status, String texto, UsuarioLogado quem) {
		jdbc.sql("""
				update movia.pendencia
				   set status = ?, encerrada_por = ?, encerrada_por_nome = ?, encerrada_em = ?, encerramento = ?,
				       versao = versao + 1
				 where id = ?""")
			.param(status)
			.param(quem.usuarioId())
			.param(quem.nome())
			.param(offset(relogio.instant()))
			.param(texto)
			.param(atual.id())
			.update();
	}

	// --- API pública para a solução sugerida (016c) ---

	@Override
	public AvisosDeProblema.Aviso aviso(UUID id) {
		UsuarioLogado quem = sessao();
		return transacao.execute(s -> {
			Pendencia p = ler(id, quem).pendencia();
			recusarPrazo(p);
			return avisoPublico(p);
		});
	}

	@Override
	public UUID avisar(NovoAviso n) {
		return avisar(new Aviso(n.categoria(), n.veiculoId(), n.motoristaId(), n.impedeRodar(), n.observacao(),
				n.papel(), n.pessoaId(), n.eu(), n.prazo())).id();
	}

	@Override
	public void trocarQuemCuida(UUID id, QuemCuida q) {
		trocar(id, new Troca(q.versao(), q.papel(), q.pessoaId(), q.eu(), q.prazo()));
	}

	@Override
	public void registrarSolucao(UUID id, UUID os, String texto) {
		UsuarioLogado quem = sessao();
		transacao.executeWithoutResult(s -> {
			Pendencia atual = travar(id, quem).pendencia();
			recusarPrazo(atual);
			jdbc.sql("""
					update movia.pendencia
					   set os_id = coalesce(?, os_id), solucao_aplicada_em = ?, versao = versao + 1
					 where id = ?""")
				.param(os)
				.param(offset(relogio.instant()))
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, List.of(alteracao("solucao", null, texto)),
					Map.of("categoria", atual.categoria(), "acao", "solucao_aplicada"));
		});
	}

	private static AvisosDeProblema.Aviso avisoPublico(Pendencia p) {
		String minusculo = Categoria.doCodigo(p.categoria()).map(c -> c.minusculo).orElse(p.categoria());
		return new AvisosDeProblema.Aviso(p.id(), p.categoria(), p.nomeDaCategoria(), minusculo,
				p.alvo().motorista() ? null : p.alvo().id(), p.alvo().motorista() ? p.alvo().id() : null,
				p.alvo().rotulo(), p.alvo().prefixo(), p.impedeRodar(), p.observacao(), p.status(), p.versao(),
				p.os());
	}

	// --- Ocorrências ligadas (016c, RN-13) ---

	@Override
	public Map<UUID, AvisoDaOcorrencia> porOcorrencia() {
		return transacao.execute(s -> {
			Map<UUID, AvisoDaOcorrencia> avisos = new HashMap<>();
			jdbc.sql(CONSULTA + " where p.ocorrencia_id is not null")
				.query((rs, i) -> lida(rs, null).pendencia())
				.list()
				.forEach(p -> avisos.put(p.ocorrencia().id(), avisoDaOcorrencia(p)));
			return avisos;
		});
	}

	/** "Em andamento · Júlio Ramos (tráfego)"; a ocorrência fica "Em tratamento" (RN-13). */
	static AvisoDaOcorrencia avisoDaOcorrencia(Pendencia p) {
		String responsavel = Papel.comPerfil(p.responsavel().papel(), p.responsavel().pessoa());
		String status = switch (p.status()) {
			case "aberta" -> "aberta";
			case "em_andamento" -> "em_tratamento";
			case "resolvida" -> "resolvida";
			default -> null;
		};
		return new AvisoDaOcorrencia(p.id(), status, status == null ? null : responsavel,
				nomeDoStatus(p.status()) + " · " + responsavel);
	}

	/** "Aberta", "Em andamento", "Resolvida", "Cancelada". */
	static String nomeDoStatus(String status) {
		return switch (status) {
			case "aberta" -> "Aberta";
			case "em_andamento" -> "Em andamento";
			case "resolvida" -> "Resolvida";
			case "cancelada" -> "Cancelada";
			default -> status;
		};
	}

	// --- Apoio do modal ---

	/**
	 * Passo 2 (RN-4): ônibus e motoristas ativos, primeiro quem tem viagem programada ou em andamento
	 * hoje, depois os demais, por prefixo e por nome. A manutenção não recebe motoristas (RN-15).
	 */
	List<OpcaoDeAlvo> alvos() {
		UsuarioLogado quem = sessao();
		LocalDate hoje = LocalDate.ofInstant(relogio.instant(), FUSO);
		return transacao.execute(s -> {
			List<OpcaoDeAlvo> opcoes = new ArrayList<>(jdbc.sql("""
					select ve.id, ve.prefixo, ve.tipo,
					       exists (select 1 from movia.viagem vi
					                where vi.veiculo_id = ve.id and vi.data = ? and vi.excluida_em is null
					                  and vi.status in ('programada', 'em_andamento')) as hoje
					  from movia.veiculo ve
					 where ve.ativo
					 order by hoje desc, ve.prefixo""")
				.param(hoje)
				.query((rs, i) -> new OpcaoDeAlvo("veiculo", rs.getObject("id", UUID.class),
						nomeDoTipo(rs.getString("tipo")) + " " + rs.getString("prefixo"), rs.getString("tipo"),
						rs.getBoolean("hoje")))
				.list());
			if (!manutencao(quem)) {
				opcoes.addAll(jdbc.sql("""
						select mo.id, mo.nome,
						       exists (select 1 from movia.viagem vi
						                where vi.motorista_id = mo.id and vi.data = ? and vi.excluida_em is null
						                  and vi.status in ('programada', 'em_andamento')) as hoje
						  from movia.motorista mo
						 where mo.ativo
						 order by hoje desc, mo.nome""")
					.param(hoje)
					.query((rs, i) -> new OpcaoDeAlvo("motorista", rs.getObject("id", UUID.class), rs.getString("nome"),
							null, rs.getBoolean("hoje")))
					.list());
			}
			return opcoes;
		});
	}

	/** "Outra pessoa" (RN-6): usuários ativos da empresa com os papéis da escolha, sem a equipe Movia. */
	List<PessoaDaEquipe> equipe() {
		return transacao.execute(s -> jdbc.sql("select id, nome, perfil from movia.equipe_da_empresa()")
			.query((rs, i) -> new PessoaDaEquipe(rs.getObject("id", UUID.class), rs.getString("nome"),
					rs.getString("perfil")))
			.list()
			.stream()
			.filter(p -> Papel.doCodigo(p.perfil()).filter(papel -> papel != Papel.ADMINISTRADOR).isPresent())
			.toList());
	}

	/**
	 * RN-8: o aviso aberto mais recente do mesmo alvo e da mesma categoria. "Já existe um aviso aberto:
	 * pneu furado no micro 1014, às 06:42, com a Oficina."
	 */
	Optional<Repetido> repetido(String categoria, UUID veiculoId, UUID motoristaId) {
		UsuarioLogado quem = sessao();
		Optional<Categoria> c = categoria == null ? Optional.empty() : Categoria.doCodigo(categoria);
		if (c.isEmpty() || (veiculoId == null) == (motoristaId == null) || (motoristaId != null && manutencao(quem))) {
			return Optional.empty();
		}
		return transacao.execute(s -> jdbc.sql(CONSULTA + """
				 where p.tipo = 'problema' and p.categoria = ? and p.status in ('aberta', 'em_andamento')
				   and (p.veiculo_id = ? or p.motorista_id = ?)
				 order by p.avisada_em desc limit 1""")
			.param(c.get().codigo)
			.param(veiculoId)
			.param(motoristaId)
			.query((rs, i) -> lida(rs, quem).pendencia())
			.optional()
			.map(p -> new Repetido(p.id(), textoDoRepetido(p))));
	}

	// --- Problemas que impedem rodar (API pública, RN-11 a RN-13) ---

	@Override
	public Map<UUID, Problema> veiculos() {
		return problemas("veiculo_id", "ve.ativo");
	}

	@Override
	public Map<UUID, Problema> motoristas() {
		return problemas("motorista_id", "mo.ativo");
	}

	@Override
	public Set<UUID> veiculosComProblemaEmAberto() {
		return transacao.execute(s -> new LinkedHashSet<>(jdbc.sql("""
				select distinct veiculo_id from movia.pendencia
				 where veiculo_id is not null and status in ('aberta', 'em_andamento')""")
			.query(UUID.class)
			.list()));
	}

	/** Pendências abertas que impedem rodar (RN-2), com o alvo ativo; com mais de uma, a avisada primeiro. */
	private Map<UUID, Problema> problemas(String coluna, String ativo) {
		return transacao.execute(s -> {
			Map<UUID, Problema> problemas = new LinkedHashMap<>();
			jdbc.sql(CONSULTA + " where p.tipo = 'problema' and p.impede_rodar and p.status in ('aberta', 'em_andamento') and p." + coluna
					+ " is not null and " + ativo + " order by p.avisada_em, p.id")
				.query((rs, i) -> Map.entry(rs.getObject(coluna, UUID.class), problema(rs)))
				.list()
				.forEach(e -> problemas.putIfAbsent(e.getKey(), e.getValue()));
			return problemas;
		});
	}

	/**
	 * Os problemas abertos que o perfil vê, do avisado primeiro para o mais recente (Início, RN-14; Alertas,
	 * 016c). Os prazos ficam de fora (017b, RN-22): a linha de Alertas e os itens de documento do Início já
	 * contam o que vence.
	 */
	List<Pendencia> abertas(Perfil perfil) {
		return transacao.execute(s -> jdbc.sql(CONSULTA
				+ " where p.tipo = 'problema' and p.status in ('aberta', 'em_andamento')"
				+ (perfil == Perfil.MANUTENCAO ? " and p.motorista_id is null" : "") + " order by p.avisada_em, p.id")
			.query((rs, i) -> lida(rs, null).pendencia())
			.list());
	}

	/**
	 * Os problemas avisados no dia (horário de Brasília) que o perfil vê, em qualquer status, para o "Diário de
	 * hoje" (031b). A manutenção não vê os de motorista (RN-15).
	 */
	List<Pendencia> avisadasNoDia(Perfil perfil, LocalDate dia) {
		return transacao.execute(s -> jdbc.sql(CONSULTA
				+ " where p.tipo = 'problema' and (p.avisada_em at time zone 'America/Sao_Paulo')::date = ?"
				+ (perfil == Perfil.MANUTENCAO ? " and p.motorista_id is null" : "") + " order by p.avisada_em, p.id")
			.param(dia)
			.query((rs, i) -> lida(rs, null).pendencia())
			.list());
	}

	// --- Leitura ---

	private static final String CONSULTA = """
			select p.id, p.tipo, p.origem, p.categoria, p.veiculo_id, p.motorista_id, p.impede_rodar, p.observacao,
			       p.responsavel_papel, p.responsavel_id, p.responsavel_nome, p.prazo, p.status, p.avisada_por_nome,
			       p.avisada_em, p.versao, ve.prefixo, ve.tipo as tipo_do_veiculo, ve.ativo as veiculo_ativo,
			       mo.nome as motorista_nome, mo.ativo as motorista_ativo, p.ocorrencia_id, oc.numero as oc_numero,
			       oc.tipo as oc_tipo, oc.data_hora as oc_data_hora, ocl.codigo as oc_linha, ocv.prefixo as oc_prefixo,
			       p.os_id, os.numero as os_numero, os.status as os_status, p.encerrada_por_nome, p.encerrada_em,
			       p.encerramento, p.solucao_aplicada_em, p.documento_id, p.plano_preventivo_id,
			       td.nome as documento_nome, td.obrigatorio as documento_obrigatorio, pp.item as plano_item
			  from movia.pendencia p
			  left join movia.veiculo ve on ve.id = p.veiculo_id
			  left join movia.motorista mo on mo.id = p.motorista_id
			  left join movia.ocorrencia oc on oc.id = p.ocorrencia_id
			  left join movia.viagem ocvi on ocvi.id = oc.viagem_id
			  left join movia.linha ocl on ocl.id = ocvi.linha_id
			  left join movia.veiculo ocv on ocv.id = oc.veiculo_id
			  left join movia.ordem_servico os on os.id = p.os_id
			  left join movia.documento doc on doc.id = p.documento_id
			  left join movia.tipo_documento td on td.id = doc.tipo_id
			  left join movia.plano_preventivo pp on pp.id = p.plano_preventivo_id
			""";

	/** A pendência que a sessão vê; 404 para a de outra empresa e, na manutenção, a de motorista. */
	private Lida ler(UUID id, UsuarioLogado quem) {
		return jdbc.sql(CONSULTA + " where p.id = ?" + (manutencao(quem) ? " and p.motorista_id is null" : ""))
			.param(id)
			.query((rs, i) -> lida(rs, quem))
			.optional()
			.orElseThrow(ProblemaDasPendencias::naoEncontrada);
	}

	/** Trava a pendência para a mudança e confere a versão que a tela mostrava (RN-9). */
	private Lida travar(UUID id, Integer versao, UsuarioLogado quem) {
		Lida lida = jdbc.sql(CONSULTA + " where p.id = ?" + (manutencao(quem) ? " and p.motorista_id is null" : "")
				+ " for update of p")
			.param(id)
			.query((rs, i) -> lida(rs, quem))
			.optional()
			.orElseThrow(ProblemaDasPendencias::naoEncontrada);
		recusarEncerrada(lida.pendencia());
		if (versao == null || versao != lida.pendencia().versao()) {
			throw ProblemaDasPendencias.alteradaPorOutraPessoa();
		}
		return lida;
	}

	/** Trava a pendência sem conferir a versão (resolver, cancelar e registrar a solução). */
	private Lida travar(UUID id, UsuarioLogado quem) {
		Lida lida = jdbc.sql(CONSULTA + " where p.id = ?" + (manutencao(quem) ? " and p.motorista_id is null" : "")
				+ " for update of p")
			.param(id)
			.query((rs, i) -> lida(rs, quem))
			.optional()
			.orElseThrow(ProblemaDasPendencias::naoEncontrada);
		recusarEncerrada(lida.pendencia());
		return lida;
	}

	/** 017b, RN-13: resolver, cancelar e a solução sugerida não valem para o prazo (409). */
	private static void recusarPrazo(Pendencia p) {
		if (p.deTipoPrazo()) {
			throw ProblemaDasPendencias.encerrada(PRAZO_SE_ENCERRA_SOZINHO);
		}
	}

	/** RN-10: o aviso resolvido ou cancelado não muda mais; o prazo encerrado também não (017b). */
	private static void recusarEncerrada(Pendencia p) {
		if (p.deTipoPrazo() && !p.aberta()) {
			throw ProblemaDasPendencias.encerrada("Este prazo já foi encerrado.");
		}
		if ("resolvida".equals(p.status())) {
			throw ProblemaDasPendencias.encerrada("Este aviso já foi resolvido.");
		}
		if ("cancelada".equals(p.status())) {
			throw ProblemaDasPendencias.encerrada("Este aviso já foi cancelado.");
		}
	}

	private Lida lida(ResultSet rs, UsuarioLogado quem) throws SQLException {
		UUID veiculo = rs.getObject("veiculo_id", UUID.class);
		Alvo alvo = veiculo != null
				? new Alvo("veiculo", veiculo, nomeDoTipo(rs.getString("tipo_do_veiculo")) + " " + rs.getString("prefixo"),
						rs.getString("tipo_do_veiculo"), rs.getString("prefixo"), rs.getBoolean("veiculo_ativo"))
				: new Alvo("motorista", rs.getObject("motorista_id", UUID.class), rs.getString("motorista_nome"), null,
						null, rs.getBoolean("motorista_ativo"));
		String papel = rs.getString("responsavel_papel");
		UUID responsavelId = rs.getObject("responsavel_id", UUID.class);
		String pessoa = rs.getString("responsavel_nome");
		String status = rs.getString("status");
		String categoria = rs.getString("categoria");
		boolean jaEhDele = quem != null && "em_andamento".equals(status) && quem.usuarioId().equals(responsavelId);
		UUID ocorrencia = rs.getObject("ocorrencia_id", UUID.class);
		OcorrenciaLigada oc = ocorrencia == null ? null
				: new OcorrenciaLigada(ocorrencia, rs.getString("oc_numero"), rs.getString("oc_tipo"),
						instante(rs, "oc_data_hora"), rs.getString("oc_linha"), rs.getString("oc_prefixo"));
		UUID osId = rs.getObject("os_id", UUID.class);
		Conserto os = osId == null ? null
				: new Conserto(osId, numeroDaOs(rs.getInt("os_numero")), rs.getString("os_status"));
		Instant encerradaEm = instante(rs, "encerrada_em");
		Encerramento encerramento = encerradaEm == null ? null
				: new Encerramento(rs.getString("encerrada_por_nome"), encerradaEm, rs.getString("encerramento"));
		Fonte fonte = fonte(rs, categoria, alvo);
		String nomeDaCategoria = fonte == null ? Categoria.doCodigo(categoria).map(c -> c.nome).orElse(categoria)
				: "documento".equals(categoria) ? "Documento" : "Preventiva";
		Pendencia p = new Pendencia(rs.getObject("id", UUID.class), rs.getString("tipo"), rs.getString("origem"),
				categoria, nomeDaCategoria, alvo, rs.getBoolean("impede_rodar"), rs.getString("observacao"),
				new Responsavel(papel, responsavelId, pessoa, Papel.rotulo(papel, pessoa)), instante(rs, "prazo"), status,
				rs.getString("avisada_por_nome"), instante(rs, "avisada_em"), rs.getInt("versao"), !jaEhDele, oc, os,
				encerramento, rs.getObject("solucao_aplicada_em") != null, fonte);
		return new Lida(p, responsavelId);
	}

	/** A fonte do prazo (017b), com o título da linha de Alertas; nula no problema. */
	private static Fonte fonte(ResultSet rs, String categoria, Alvo alvo) throws SQLException {
		UUID documento = rs.getObject("documento_id", UUID.class);
		if (documento != null) {
			String nome = rs.getString("documento_nome") + (rs.getBoolean("documento_obrigatorio") ? "" : " (opcional)");
			return new Fonte(categoria, documento, nome, nome + " — " + alvo.rotulo());
		}
		UUID item = rs.getObject("plano_preventivo_id", UUID.class);
		if (item != null) {
			String nome = rs.getString("plano_item");
			return new Fonte(categoria, item, nome, nome + " — " + alvo.rotulo());
		}
		return null;
	}

	private Problema problema(ResultSet rs) throws SQLException {
		Lida l = lida(rs, null);
		Pendencia p = l.pendencia();
		String minusculo = Categoria.doCodigo(p.categoria()).map(c -> c.minusculo).orElse(p.categoria());
		return new Problema(p.id(), p.categoria(), minusculo, p.avisadaEm(), p.avisadaPor(), p.responsavel().rotulo());
	}

	// --- Gravação ---

	/** Grava o responsável e o prazo, com o status da RN-10, e o histórico só do que mudou. */
	private Pendencia gravarResponsavel(Lida lida, Responsavel novo, Instant prazo, UsuarioLogado quem) {
		Pendencia atual = lida.pendencia();
		String status = novo.pessoaId() != null ? "em_andamento" : "aberta";
		List<Alteracao> alteracoes = new ArrayList<>();
		boolean mudouResponsavel = !novo.papel().equals(atual.responsavel().papel())
				|| !Objects.equals(novo.pessoaId(), lida.responsavelId());
		if (mudouResponsavel) {
			alteracoes.add(alteracao("responsavel", atual.responsavel().rotulo(), novo.rotulo()));
		}
		if (!Objects.equals(prazo, atual.prazo())) {
			alteracoes.add(alteracao("prazo", prazoGravado(atual.prazo()), prazoGravado(prazo)));
		}
		if (!status.equals(atual.status())) {
			alteracoes.add(alteracao("status", atual.status(), status));
		}
		if (alteracoes.isEmpty()) {
			return atual;
		}
		jdbc.sql("""
				update movia.pendencia
				   set responsavel_papel = ?, responsavel_id = ?, responsavel_nome = ?, prazo = ?, status = ?,
				       versao = versao + 1
				 where id = ?""")
			.param(novo.papel())
			.param(novo.pessoaId())
			.param(novo.pessoa())
			.param(offset(prazo))
			.param(status)
			.param(atual.id())
			.update();
		registro.registrar(ENTIDADE, atual.id(), Operacao.ALTERACAO, alteracoes,
				Map.of("categoria", atual.categoria()));
		return ler(atual.id(), quem).pendencia();
	}

	/**
	 * Quem cuida (RN-6 e RN-7): "Eu" (a pessoa da sessão, com o papel do perfil dela), ou um papel da
	 * escolha e, se quiser, uma pessoa ativa da empresa com aquele perfil.
	 */
	private Responsavel responsavel(String papelInformado, UUID pessoaId, Boolean eu, UsuarioLogado quem,
			Map<String, String> erros) {
		if (Boolean.TRUE.equals(eu)) {
			Papel papel = papelDaSessao(quem);
			return new Responsavel(papel.codigo, quem.usuarioId(), quem.nome(), Papel.rotulo(papel.codigo, quem.nome()));
		}
		Optional<Papel> papel = papelInformado == null ? Optional.empty() : Papel.doCodigo(papelInformado);
		if (papel.isEmpty()) {
			erros.put("responsavel", ESCOLHA_QUEM_CUIDA);
			return null;
		}
		String codigo = papel.get().codigo;
		if (pessoaId == null) {
			if (papel.get() == Papel.ADMINISTRADOR) {
				erros.put("responsavel", ESCOLHA_QUEM_CUIDA);
				return null;
			}
			return new Responsavel(codigo, null, null, Papel.rotulo(codigo, null));
		}
		if (pessoaId.equals(quem.usuarioId()) && codigo.equals(papelDaSessao(quem).codigo)) {
			return new Responsavel(codigo, quem.usuarioId(), quem.nome(), Papel.rotulo(codigo, quem.nome()));
		}
		Optional<String> nome = jdbc.sql("select nome from movia.equipe_da_empresa() where id = ? and perfil = ?")
			.param(pessoaId)
			.param(codigo)
			.query(String.class)
			.optional();
		if (nome.isEmpty()) {
			erros.put("pessoa", PESSOA_SEM_O_PAPEL);
			return null;
		}
		return new Responsavel(codigo, pessoaId, nome.get(), Papel.rotulo(codigo, nome.get()));
	}

	/**
	 * O prazo informado, em São Paulo (RN-6 e RN-7). Precisa ser depois de agora, salvo quando é o mesmo
	 * já gravado (trocar só o responsável de um aviso com o prazo vencido continua possível).
	 */
	private Instant prazo(String informado, Instant atual, Map<String, String> erros) {
		if (informado == null || informado.isBlank()) {
			return null;
		}
		Instant prazo;
		try {
			prazo = LocalDateTime.parse(informado.strip()).atZone(FUSO).toInstant();
		}
		catch (DateTimeParseException e) {
			erros.put("prazo", PRAZO_INVALIDO);
			return null;
		}
		if (!prazo.equals(atual) && !prazo.isAfter(relogio.instant())) {
			erros.put("prazo", PRAZO_NO_PASSADO);
		}
		return prazo;
	}

	// --- Textos ---

	/** "Já existe um aviso aberto: pneu furado no micro 1014, às 06:42, com a Oficina." (RN-8) */
	private String textoDoRepetido(Pendencia p) {
		Categoria c = Categoria.doCodigo(p.categoria()).orElseThrow();
		String oQue;
		if (p.alvo().motorista()) {
			oQue = c == Categoria.MOTORISTA_FALTOU ? p.alvo().rotulo() + " faltou"
					: c.minusculo + " com " + p.alvo().rotulo();
		}
		else {
			oQue = c.minusculo + ("van".equals(p.alvo().tipoDoVeiculo()) ? " na " : " no ") + p.alvo().rotulo();
		}
		String com = p.responsavel().pessoa() != null ? p.responsavel().pessoa()
				: Papel.doCodigo(p.responsavel().papel()).map(papel -> papel.artigo + " " + papel.rotulo)
					.orElse(p.responsavel().rotulo());
		return "Já existe um aviso aberto: " + oQue + ", " + quando(p.avisadaEm()) + ", com " + com + ".";
	}

	/** "às 06:42" hoje; "em 05/10/2026 às 06:42" em outro dia. */
	String quando(Instant instante) {
		LocalDateTime local = LocalDateTime.ofInstant(instante, FUSO);
		LocalDate hoje = LocalDate.ofInstant(relogio.instant(), FUSO);
		return local.toLocalDate().equals(hoje) ? "às " + local.format(HORA)
				: "em " + local.format(DATA) + " às " + local.format(HORA);
	}

	/** ", até 12:15" hoje; ", até 07/10/2026, 09:00" em outro dia (RN-14). */
	String ate(Instant prazo) {
		if (prazo == null) {
			return "";
		}
		LocalDateTime local = LocalDateTime.ofInstant(prazo, FUSO);
		LocalDate hoje = LocalDate.ofInstant(relogio.instant(), FUSO);
		return local.toLocalDate().equals(hoje) ? ", até " + local.format(HORA)
				: ", até " + local.format(DATA) + ", " + local.format(HORA);
	}

	LocalDate hoje() {
		return LocalDate.ofInstant(relogio.instant(), FUSO);
	}

	/** "ônibus", "micro", "van" no meio da frase. */
	static String nomeDoTipo(String tipo) {
		return "onibus".equals(tipo) || tipo == null ? "ônibus" : tipo;
	}

	// --- Apoio ---

	private static UsuarioLogado sessao() {
		return UsuarioLogado.atual().orElseThrow(() -> new IllegalStateException("Ação na pendência sem sessão"));
	}

	private static boolean manutencao(UsuarioLogado quem) {
		return quem != null && quem.perfil() == Perfil.MANUTENCAO;
	}

	/** O papel do perfil da sessão; o admin do sistema entra como administrador (007). */
	private static Papel papelDaSessao(UsuarioLogado quem) {
		return Papel.doCodigo(quem.perfil().codigo()).orElseThrow(ProblemaDasPendencias::naoEncontrada);
	}

	private Optional<Alvo> veiculo(UUID id) {
		return jdbc.sql("select id, prefixo, tipo, ativo from movia.veiculo where id = ?")
			.param(id)
			.query((rs, i) -> new Alvo("veiculo", id, nomeDoTipo(rs.getString("tipo")) + " " + rs.getString("prefixo"),
					rs.getString("tipo"), rs.getString("prefixo"), rs.getBoolean("ativo")))
			.optional();
	}

	private Optional<Alvo> motorista(UUID id) {
		return jdbc.sql("select id, nome, ativo from movia.motorista where id = ?")
			.param(id)
			.query((rs, i) -> new Alvo("motorista", id, rs.getString("nome"), null, null, rs.getBoolean("ativo")))
			.optional();
	}

	/** 241 vira "OS-0241" (024). */
	static String numeroDaOs(int numero) {
		return String.format("OS-%04d", numero);
	}

	private static Alteracao alteracao(String campo, String antes, String depois) {
		return new Alteracao(campo, antes, depois, false);
	}

	/** O prazo no histórico, como dia e hora de São Paulo ({@code 2026-10-06T12:15}); nulo sem prazo. */
	private static String prazoGravado(Instant prazo) {
		return prazo == null ? null : LocalDateTime.ofInstant(prazo, FUSO).format(PRAZO_GRAVADO);
	}

	private static OffsetDateTime offset(Instant instante) {
		return instante == null ? null : OffsetDateTime.ofInstant(instante, FUSO);
	}

	private static Instant instante(ResultSet rs, String coluna) throws SQLException {
		OffsetDateTime valor = rs.getObject(coluna, OffsetDateTime.class);
		return valor == null ? null : valor.toInstant();
	}

}
