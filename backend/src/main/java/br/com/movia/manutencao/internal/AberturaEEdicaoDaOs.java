package br.com.movia.manutencao.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.manutencao.AberturaDeOs;
import br.com.movia.manutencao.internal.RegrasDaOs.Status;
import br.com.movia.manutencao.internal.ServicoDeManutencao.ItemDoPlano;
import br.com.movia.manutencao.internal.ServicoDeManutencao.OrdemDeServico;

/**
 * Abrir uma OS (nova ou pelo plano preventivo), editar os dados de uma OS em andamento e corrigir os
 * custos de uma concluída (demanda 024c), cada um numa transação na empresa do contexto (o RLS isola
 * as empresas). As OS são gravadas com SQL direto, então o histórico sai explicitamente pelo
 * {@link RegistroDeHistorico} (ADR-019), na mesma transação: tudo ou nada.
 *
 * <p>O número é o maior da empresa + 1, com uma trava por empresa ({@code pg_advisory_xact_lock}) que
 * faz duas aberturas simultâneas esperarem uma pela outra (CA-6); a chave única
 * {@code (empresa_id, numero)} continua sendo a garantia final. Os itens do plano são travados
 * ({@code for update}) antes de conferir se já estão noutra OS aberta (RN-4).
 */
@Service
class AberturaEEdicaoDaOs implements AberturaDeOs {

	static final int DESCRICAO_MAXIMA = 1000;
	static final int OCORRENCIA_MAXIMA = 20;
	static final int TEXTO_MAXIMO = 120;
	/** Tamanho da coluna {@code origem} (V24). */
	static final int ORIGEM_MAXIMA = 200;

	static final String ESCOLHA_O_ONIBUS = "Escolha o ônibus";
	static final String ONIBUS_ATIVO = "Escolha um ônibus ativo da empresa";
	static final String ESCOLHA_O_TIPO = "Escolha o tipo";
	static final String DESCREVA = "Descreva o serviço";
	static final String ATE_1000 = "Use até 1.000 caracteres";
	static final String ESCOLHA_A_ORIGEM = "Escolha a origem";
	static final String NUMERO_DA_OCORRENCIA = "Informe o número da ocorrência";
	/** [HIPÓTESE] "Outra" sem texto. */
	static final String DESCREVA_A_ORIGEM = "Descreva a origem";
	static final String PODE_RODAR = "Diga se o ônibus pode rodar";
	/** [HIPÓTESE] a tela sempre manda (Própria é o valor inicial); só a API chega aqui. */
	static final String ESCOLHA_A_OFICINA = "Escolha a oficina";
	static final String NOME_DA_OFICINA = "Informe o nome da oficina";
	static final String PREVISAO_PASSADA = "A previsão não pode ser antes de agora";
	static final String ITENS_DESTE_ONIBUS = "Escolha itens do plano deste ônibus";
	/** [HIPÓTESE] itens do plano numa OS corretiva. */
	static final String SO_PREVENTIVA = "Itens do plano só numa OS preventiva";
	static final String NAO_EDITA = "OS concluída ou cancelada não pode ser editada.";
	static final String EDITADA_POR_OUTRA = "Esta OS foi alterada por outra pessoa enquanto você editava. Feche e abra "
			+ "de novo para ver a versão atual.";
	/** [HIPÓTESE] corrigir custos de OS que não está concluída. */
	static final String SO_CONCLUIDA_CORRIGE = "Só os custos de uma OS concluída se corrigem aqui.";

	/** O que o painel "Editar a OS-0241" envia (RN-6). Nulo em {@code origem} e nos itens mantém o atual. */
	record Edicao(Integer versao, String descricao, String origem, String ocorrencia, String origemOutra,
			Boolean impedeRodar, String oficina, String oficinaNome, String responsavel, Instant previsao,
			List<UUID> itensDoPlano) {
	}

	/** O modal "Corrigir custos" (RN-8). */
	record CorrecaoDeCustos(Integer versao, BigDecimal custoPecas, BigDecimal custoMaoObra, String motivo) {
	}

	/** @param mudancas quantas linhas foram para o histórico (0: "Nada mudou na OS-0241.") */
	record ResultadoDaEdicao(OrdemDeServico os, int mudancas) {
	}

	/** O que a abertura e a edição têm em comum, já validado e normalizado. */
	private record Campos(String descricao, String origem, Boolean impedeRodar, String oficinaTipo,
			String oficinaNome, String responsavel, Instant previsao) {
	}

	private record Onibus(UUID id, String prefixo) {
	}

	private record ItemTravado(UUID id, UUID veiculoId, String item) {
	}

	/** A OS travada para editar ou corrigir os custos. */
	private record Atual(UUID id, String numero, UUID veiculoId, String tipo, Status status, String descricao,
			String origem, boolean impedeRodar, String oficinaTipo, String oficinaNome, String responsavel,
			Instant previsao, BigDecimal custoPecas, BigDecimal custoMaoObra, int versao) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final ServicoDeManutencao leitura;
	private final RegistroDeHistorico registro;
	private final Clock relogio;

	AberturaEEdicaoDaOs(JdbcClient jdbc, TransactionTemplate transacao, ServicoDeManutencao leitura,
			RegistroDeHistorico registro, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.leitura = leitura;
		this.registro = registro;
		this.relogio = relogio.orElse(Clock.system(ServicoDeManutencao.FUSO));
	}

	@Override
	public OsAberta abrir(NovaOs pedido) {
		OrdemDeServico os = abrirOs(pedido);
		return new OsAberta(os.id(), os.numero(), os.veiculoId(), os.veiculo());
	}

	/** RN-3: grava a OS Aberta, liga os itens e registra "Abriu a OS" com os valores iniciais. */
	OrdemDeServico abrirOs(NovaOs pedido) {
		return transacao.execute(s -> {
			Instant agora = relogio.instant();
			Map<String, String> erros = new LinkedHashMap<>();
			Onibus onibus = null;
			if (pedido.onibus() == null) {
				erros.put("onibus", ESCOLHA_O_ONIBUS);
			}
			else {
				onibus = jdbc.sql("select id, prefixo from movia.veiculo where id = ? and ativo")
					.param(pedido.onibus())
					.query((rs, i) -> new Onibus(rs.getObject("id", UUID.class), rs.getString("prefixo")))
					.optional()
					.orElse(null);
				if (onibus == null) {
					erros.put("onibus", ONIBUS_ATIVO);
				}
			}
			String tipo = pedido.tipo();
			if (!"preventiva".equals(tipo) && !"corretiva".equals(tipo)) {
				erros.put("tipo", ESCOLHA_O_TIPO);
			}
			Campos campos = validar(erros, pedido.descricao(), pedido.origem(), pedido.ocorrencia(),
					pedido.origemOutra(), pedido.impedeRodar(), pedido.oficina(), pedido.oficinaNome(),
					pedido.responsavel(), pedido.previsao(), true, null, agora);
			Set<UUID> pedidos = semRepetir(pedido.itensDoPlano());
			List<ItemTravado> itens = List.of();
			if (!pedidos.isEmpty()) {
				if ("corretiva".equals(tipo)) {
					erros.put("itensDoPlano", SO_PREVENTIVA);
				}
				else if (onibus != null) {
					itens = travarItens(pedidos);
					conferirOnibusDosItens(erros, pedidos, itens, onibus.id());
				}
			}
			if (!erros.isEmpty()) {
				throw ProblemaDaManutencao.camposInvalidos(AcoesNaOs.CORRIJA_OS_CAMPOS, erros);
			}
			recusarItensEmOutraOs(itens, null);

			String origem = "plano".equals(pedido.origem()) ? origemDoPlano(onibus.id(), itens) : campos.origem();
			// Uma abertura por vez na empresa: o "maior + 1" não se repete (CA-6).
			jdbc.sql("""
					select pg_advisory_xact_lock(
					         hashtextextended('movia.ordem_servico.numero:' || movia.empresa_atual()::text, 0))""")
				.query((rs, i) -> 0)
				.list();
			int numero = jdbc.sql("select coalesce(max(numero), 0) + 1 from movia.ordem_servico")
				.query(Integer.class)
				.single();
			UUID id = UUID.randomUUID();
			jdbc.sql("""
					insert into movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao,
					                                 oficina_tipo, oficina_nome, responsavel, abertura, previsao,
					                                 impede_rodar, retrabalho)
					values (?, movia.empresa_atual(), ?, ?, ?, 'aberta', ?, ?, ?, ?, ?, ?, ?, ?, false)""")
				.param(id)
				.param(numero)
				.param(onibus.id())
				.param(tipo)
				.param(origem)
				.param(campos.descricao())
				.param(campos.oficinaTipo())
				.param(campos.oficinaNome())
				.param(campos.responsavel())
				.param(OffsetDateTime.ofInstant(agora, ServicoDeManutencao.FUSO))
				.param(instante(campos.previsao()))
				.param(campos.impedeRodar())
				.update();
			for (ItemTravado item : itens) {
				ligar(id, item);
			}

			List<Alteracao> iniciais = new ArrayList<>();
			iniciais.add(nova("onibus", onibus.prefixo()));
			iniciais.add(nova("tipo", tipo));
			iniciais.add(nova("descricao", campos.descricao()));
			iniciais.add(nova("origem", origem));
			iniciais.add(nova("impedeRodar", String.valueOf(campos.impedeRodar())));
			iniciais.add(nova("oficina", oficina(campos.oficinaTipo(), campos.oficinaNome())));
			if (campos.responsavel() != null) {
				iniciais.add(nova("responsavel", campos.responsavel()));
			}
			if (campos.previsao() != null) {
				iniciais.add(nova("previsao", campos.previsao().toString()));
			}
			for (ItemTravado item : itens) {
				iniciais.add(nova("itemDoPlano", item.item()));
			}
			String textoDoNumero = ServicoDeManutencao.numero(numero);
			registro.registrar(AcoesNaOs.ENTIDADE, id, Operacao.CRIACAO, iniciais, Map.of("numero", textoDoNumero));
			return detalhe(id);
		});
	}

	/** RN-6 e RN-7: só os campos que mudaram vão para o histórico, uma linha por campo. */
	ResultadoDaEdicao editar(UUID id, Edicao pedido) {
		return transacao.execute(s -> {
			Instant agora = relogio.instant();
			Atual os = travar(id);
			if (!os.status().aberto()) {
				throw ProblemaDaManutencao.conflito(NAO_EDITA);
			}
			conferirVersao(os, pedido.versao());
			Map<String, String> erros = new LinkedHashMap<>();
			boolean trocaOrigem = pedido.origem() != null;
			Campos campos = validar(erros, pedido.descricao(), pedido.origem(), pedido.ocorrencia(),
					pedido.origemOutra(), pedido.impedeRodar(), pedido.oficina(), pedido.oficinaNome(),
					pedido.responsavel(), pedido.previsao(), trocaOrigem, os.previsao(), agora);
			List<ItemTravado> itens = null;
			if (pedido.itensDoPlano() != null) {
				Set<UUID> pedidos = semRepetir(pedido.itensDoPlano());
				if (!pedidos.isEmpty() && "corretiva".equals(os.tipo())) {
					erros.put("itensDoPlano", SO_PREVENTIVA);
				}
				else {
					itens = travarItens(pedidos);
					conferirOnibusDosItens(erros, pedidos, itens, os.veiculoId());
				}
			}
			if (!erros.isEmpty()) {
				throw ProblemaDaManutencao.camposInvalidos(AcoesNaOs.CORRIJA_OS_CAMPOS, erros);
			}

			List<Alteracao> alteracoes = new ArrayList<>();
			List<ItemTravado> ligar = new ArrayList<>();
			List<ItemTravado> desligar = new ArrayList<>();
			if (itens != null) {
				List<ItemTravado> ligados = itensLigados(id);
				Set<UUID> idsPedidos = itens.stream().map(ItemTravado::id).collect(Collectors.toSet());
				Set<UUID> idsLigados = ligados.stream().map(ItemTravado::id).collect(Collectors.toSet());
				itens.stream().filter(i -> !idsLigados.contains(i.id())).forEach(ligar::add);
				ligados.stream().filter(i -> !idsPedidos.contains(i.id())).forEach(desligar::add);
				recusarItensEmOutraOs(ligar, id);
			}
			String origem = !trocaOrigem ? os.origem()
					: "plano".equals(pedido.origem())
							? origemDoPlano(os.veiculoId(), itens != null ? itens : itensLigados(id))
							: campos.origem();
			seMudou(alteracoes, "descricao", os.descricao(), campos.descricao());
			seMudou(alteracoes, "origem", os.origem(), origem);
			seMudou(alteracoes, "impedeRodar", String.valueOf(os.impedeRodar()), String.valueOf(campos.impedeRodar()));
			seMudou(alteracoes, "oficina", oficina(os.oficinaTipo(), os.oficinaNome()),
					oficina(campos.oficinaTipo(), campos.oficinaNome()));
			seMudou(alteracoes, "responsavel", os.responsavel(), campos.responsavel());
			seMudou(alteracoes, "previsao", texto(os.previsao()), texto(campos.previsao()));
			ligar.forEach(i -> alteracoes.add(nova("itemDoPlano", i.item())));
			desligar.forEach(i -> alteracoes.add(new Alteracao("itemDoPlano", i.item(), null, false)));
			if (alteracoes.isEmpty()) {
				return new ResultadoDaEdicao(detalhe(id), 0);
			}

			// Passa a impedir rodar: o "parado há" conta de agora (como a entrada em execução, 024b).
			boolean passaAPrender = campos.impedeRodar() && !os.impedeRodar() && os.status() != Status.EM_EXECUCAO;
			jdbc.sql("""
					update movia.ordem_servico
					   set descricao = ?, origem = ?, impede_rodar = ?, oficina_tipo = ?, oficina_nome = ?,
					       responsavel = ?, previsao = ?, versao = versao + 1,
					       parado_desde = case when ? then ? else parado_desde end
					 where id = ?""")
				.param(campos.descricao())
				.param(origem)
				.param(campos.impedeRodar())
				.param(campos.oficinaTipo())
				.param(campos.oficinaNome())
				.param(campos.responsavel())
				.param(instante(campos.previsao()))
				.param(passaAPrender)
				.param(OffsetDateTime.ofInstant(agora, ServicoDeManutencao.FUSO))
				.param(id)
				.update();
			for (ItemTravado item : desligar) {
				jdbc.sql("delete from movia.ordem_servico_plano where ordem_servico_id = ? and plano_preventivo_id = ?")
					.param(id)
					.param(item.id())
					.update();
			}
			for (ItemTravado item : ligar) {
				ligar(id, item);
			}
			registro.registrar(AcoesNaOs.ENTIDADE, id, Operacao.ALTERACAO, alteracoes, Map.of("numero", os.numero()));
			return new ResultadoDaEdicao(detalhe(id), alteracoes.size());
		});
	}

	/** RN-8: peças e mão de obra de uma OS concluída, com motivo. Km e plano não se corrigem aqui. */
	ResultadoDaEdicao corrigirCustos(UUID id, CorrecaoDeCustos pedido) {
		return transacao.execute(s -> {
			Atual os = travar(id);
			if (os.status() != Status.CONCLUIDA) {
				throw ProblemaDaManutencao.conflito(SO_CONCLUIDA_CORRIGE);
			}
			conferirVersao(os, pedido.versao());
			BigDecimal pecas = arredondar(pedido.custoPecas());
			BigDecimal maoDeObra = arredondar(pedido.custoMaoObra());
			Map<String, String> erros = new LinkedHashMap<>();
			conferirValor(erros, "custoPecas", pecas, "Informe o custo de peças");
			conferirValor(erros, "custoMaoObra", maoDeObra, "Informe o custo de mão de obra");
			if (!erros.isEmpty()) {
				throw ProblemaDaManutencao.camposInvalidos(AcoesNaOs.CORRIJA_OS_CAMPOS, erros);
			}
			String motivo = Auditoria.exigirMotivo(pedido.motivo());
			if (motivo.length() < AcoesNaOs.MOTIVO_MINIMO || motivo.length() > AcoesNaOs.MOTIVO_MAXIMO) {
				throw ProblemaDaManutencao.camposInvalidos(AcoesNaOs.TAMANHO_DO_MOTIVO,
						Map.of("motivo", AcoesNaOs.TAMANHO_DO_MOTIVO));
			}
			List<Alteracao> alteracoes = new ArrayList<>();
			seMudou(alteracoes, "custoPecas", texto(os.custoPecas()), texto(pecas));
			seMudou(alteracoes, "custoMaoObra", texto(os.custoMaoObra()), texto(maoDeObra));
			if (alteracoes.isEmpty()) {
				return new ResultadoDaEdicao(detalhe(id), 0);
			}
			jdbc.sql("update movia.ordem_servico set custo_pecas = ?, custo_mao_obra = ?, versao = versao + 1 where id = ?")
				.param(pecas)
				.param(maoDeObra)
				.param(id)
				.update();
			registro.registrar(AcoesNaOs.ENTIDADE, id, Operacao.ALTERACAO, alteracoes, Map.of("numero", os.numero()),
					motivo);
			return new ResultadoDaEdicao(detalhe(id), alteracoes.size());
		});
	}

	// --- validação ---

	/**
	 * RN-5, campos comuns à abertura e à edição. Na edição, a origem só é conferida quando trocada, e a
	 * previsão só quando mudou (uma previsão antiga que ficou no passado não impede salvar o resto).
	 */
	private static Campos validar(Map<String, String> erros, String descricaoInformada, String origemInformada,
			String ocorrenciaInformada, String outraInformada, Boolean impedeRodar, String oficinaInformada,
			String nomeInformado, String responsavelInformado, Instant previsao, boolean conferirOrigem,
			Instant previsaoAtual, Instant agora) {
		String descricao = limpo(descricaoInformada);
		if (descricao == null) {
			erros.put("descricao", DESCREVA);
		}
		else if (descricao.length() > DESCRICAO_MAXIMA) {
			erros.put("descricao", ATE_1000);
		}
		String origem = null;
		if (conferirOrigem) {
			origem = origem(erros, origemInformada, ocorrenciaInformada, outraInformada);
		}
		if (impedeRodar == null) {
			erros.put("impedeRodar", PODE_RODAR);
		}
		String nome = null;
		if (!"propria".equals(oficinaInformada) && !"terceirizada".equals(oficinaInformada)) {
			erros.put("oficina", ESCOLHA_A_OFICINA);
		}
		else if ("terceirizada".equals(oficinaInformada)) {
			nome = limpo(nomeInformado);
			if (nome == null) {
				erros.put("oficinaNome", NOME_DA_OFICINA);
			}
			else if (nome.length() > TEXTO_MAXIMO) {
				erros.put("oficinaNome", ateCaracteres(TEXTO_MAXIMO));
			}
		}
		String responsavel = limpo(responsavelInformado);
		if (responsavel != null && responsavel.length() > TEXTO_MAXIMO) {
			erros.put("responsavel", ateCaracteres(TEXTO_MAXIMO));
		}
		if (previsao != null && !previsao.equals(previsaoAtual) && previsao.isBefore(agora)) {
			erros.put("previsao", PREVISAO_PASSADA);
		}
		return new Campos(descricao, origem, impedeRodar, oficinaInformada, nome, responsavel, previsao);
	}

	/** O texto da origem no formato da massa (RN-3); o do plano é montado com os itens, à parte. */
	private static String origem(Map<String, String> erros, String origem, String ocorrenciaInformada,
			String outraInformada) {
		if (origem == null) {
			erros.put("origem", ESCOLHA_A_ORIGEM);
			return null;
		}
		switch (origem) {
			case "plano":
				return "plano";
			case "checklist":
				return "checklist do motorista";
			case "trafego":
				return "tráfego";
			case "ocorrencia": {
				String numero = limpo(ocorrenciaInformada);
				if (numero == null) {
					erros.put("ocorrencia", NUMERO_DA_OCORRENCIA);
					return null;
				}
				if (numero.length() > OCORRENCIA_MAXIMA) {
					erros.put("ocorrencia", ateCaracteres(OCORRENCIA_MAXIMA));
					return null;
				}
				return "ocorrência " + numero;
			}
			case "outra": {
				String texto = limpo(outraInformada);
				if (texto == null) {
					erros.put("origemOutra", DESCREVA_A_ORIGEM);
					return null;
				}
				if (texto.length() > TEXTO_MAXIMO) {
					erros.put("origemOutra", ateCaracteres(TEXTO_MAXIMO));
					return null;
				}
				return texto;
			}
			default:
				erros.put("origem", ESCOLHA_A_ORIGEM);
				return null;
		}
	}

	private static void conferirValor(Map<String, String> erros, String campo, BigDecimal valor, String falta) {
		if (valor == null) {
			erros.put(campo, falta);
		}
		else if (valor.signum() < 0 || valor.compareTo(AcoesNaOs.VALOR_MAXIMO) > 0) {
			erros.put(campo, AcoesNaOs.VALOR_FORA_DA_FAIXA);
		}
	}

	private static void conferirVersao(Atual os, Integer versao) {
		if (versao != null && versao != os.versao()) {
			throw ProblemaDaManutencao.conflito(EDITADA_POR_OUTRA);
		}
	}

	// --- itens do plano ---

	/** Os itens pedidos que existem na empresa (o RLS esconde os das outras), travados. */
	private List<ItemTravado> travarItens(Set<UUID> ids) {
		if (ids.isEmpty()) {
			return List.of();
		}
		return jdbc.sql("""
				select id, veiculo_id, item from movia.plano_preventivo
				 where id in (:ids)
				 order by item
				   for update""")
			.param("ids", List.copyOf(ids))
			.query((rs, i) -> new ItemTravado(rs.getObject("id", UUID.class), rs.getObject("veiculo_id", UUID.class),
					rs.getString("item")))
			.list();
	}

	private static void conferirOnibusDosItens(Map<String, String> erros, Set<UUID> pedidos, List<ItemTravado> itens,
			UUID onibus) {
		if (itens.size() != pedidos.size() || itens.stream().anyMatch(i -> !i.veiculoId().equals(onibus))) {
			erros.put("itensDoPlano", ITENS_DESTE_ONIBUS);
		}
	}

	/** Id que nenhuma OS tem, para a abertura (sem OS própria a excluir da conferência). */
	private static final UUID NENHUMA = new UUID(0, 0);

	/** RN-4: 409 se algum item já está noutra OS não concluída nem cancelada. */
	private void recusarItensEmOutraOs(List<ItemTravado> itens, UUID propria) {
		for (ItemTravado item : itens) {
			jdbc.sql("""
					select os.numero
					  from movia.ordem_servico_plano l
					  join movia.ordem_servico os on os.id = l.ordem_servico_id
					 where l.plano_preventivo_id = ? and os.status not in ('concluida', 'cancelada')
					   and os.id <> ?
					 order by os.abertura desc
					 limit 1""")
				.param(item.id())
				.param(propria != null ? propria : NENHUMA)
				.query(Integer.class)
				.optional()
				.ifPresent(numero -> {
					throw ProblemaDaManutencao
						.conflito("Este item do plano já está na " + ServicoDeManutencao.numero(numero) + ".");
				});
		}
	}

	private List<ItemTravado> itensLigados(UUID os) {
		return jdbc.sql("""
				select p.id, p.veiculo_id, p.item
				  from movia.ordem_servico_plano l
				  join movia.plano_preventivo p on p.id = l.plano_preventivo_id
				 where l.ordem_servico_id = ?
				 order by p.item""")
			.param(os)
			.query((rs, i) -> new ItemTravado(rs.getObject("id", UUID.class), rs.getObject("veiculo_id", UUID.class),
					rs.getString("item")))
			.list();
	}

	private void ligar(UUID os, ItemTravado item) {
		jdbc.sql("""
				insert into movia.ordem_servico_plano (empresa_id, ordem_servico_id, plano_preventivo_id, veiculo_id)
				values (movia.empresa_atual(), ?, ?, ?)""")
			.param(os)
			.param(item.id())
			.param(item.veiculoId())
			.update();
	}

	/**
	 * "plano (alinhamento e balanceamento — vencida há 1.200 km)" (RN-3), com a situação de cada item
	 * calculada agora; vários itens separados por ";". Sem itens, só "plano". Cortado em 200 caracteres.
	 */
	private String origemDoPlano(UUID onibus, List<ItemTravado> itens) {
		if (itens.isEmpty()) {
			return "plano";
		}
		Set<UUID> ids = itens.stream().map(ItemTravado::id).collect(Collectors.toSet());
		String partes = leitura.plano(onibus)
			.stream()
			.filter(p -> ids.contains(p.id()))
			.map(p -> {
				String nome = minuscula(p.item());
				String situacao = situacaoEmTexto(p);
				return situacao == null ? nome : nome + " — " + situacao;
			})
			.collect(Collectors.joining("; "));
		String origem = "plano (" + partes + ")";
		return origem.length() <= ORIGEM_MAXIMA ? origem : origem.substring(0, ORIGEM_MAXIMA - 1) + "…";
	}

	/** "vencida há 1.200 km", "faltam 420 km", "faltam 15 dias", pela medida que decide (024 RN-2). */
	static String situacaoEmTexto(ItemDoPlano p) {
		if ("km".equals(p.medida()) && p.faltamKm() != null) {
			int faltam = p.faltamKm();
			return faltam < 0 ? "vencida há " + milhar(-faltam) + " km" : "faltam " + milhar(faltam) + " km";
		}
		if ("dias".equals(p.medida()) && p.faltamDias() != null) {
			int dias = p.faltamDias();
			if (dias < 0) {
				return "vencida há " + milhar(-dias) + (dias == -1 ? " dia" : " dias");
			}
			return dias == 1 ? "falta 1 dia" : "faltam " + milhar(dias) + " dias";
		}
		return null;
	}

	// --- apoio ---

	/** Trava a OS para editar ou corrigir; 404 se não existe na empresa (inclusive a de outra). */
	private Atual travar(UUID id) {
		return jdbc.sql("""
				select id, numero, veiculo_id, tipo, status, descricao, origem, impede_rodar, oficina_tipo, oficina_nome,
				       responsavel, previsao, custo_pecas, custo_mao_obra, versao
				  from movia.ordem_servico
				 where id = ?
				   for update""")
			.param(id)
			.query((rs, i) -> new Atual(rs.getObject("id", UUID.class),
					ServicoDeManutencao.numero(rs.getInt("numero")), rs.getObject("veiculo_id", UUID.class),
					rs.getString("tipo"), Status.doCodigo(rs.getString("status")).orElseThrow(),
					rs.getString("descricao"), rs.getString("origem"), rs.getBoolean("impede_rodar"),
					rs.getString("oficina_tipo"), rs.getString("oficina_nome"), rs.getString("responsavel"),
					ServicoDeManutencao.instante(rs, "previsao"), rs.getBigDecimal("custo_pecas"),
					rs.getBigDecimal("custo_mao_obra"), rs.getInt("versao")))
			.optional()
			.orElseThrow(ProblemaDaManutencao::naoEncontrada);
	}

	private OrdemDeServico detalhe(UUID id) {
		return leitura.buscar(id).orElseThrow(ProblemaDaManutencao::naoEncontrada);
	}

	/** "Própria" ou "Terceirizada — Auto Elétrica Sol (fictícia)", como no detalhe (024 RN-5). */
	static String oficina(String tipo, String nome) {
		return "propria".equals(tipo) ? "Própria" : "Terceirizada — " + nome;
	}

	private static Set<UUID> semRepetir(List<UUID> ids) {
		Set<UUID> conjunto = new LinkedHashSet<>();
		if (ids != null) {
			ids.stream().filter(Objects::nonNull).forEach(conjunto::add);
		}
		return conjunto;
	}

	private static OffsetDateTime instante(Instant valor) {
		return valor == null ? null : OffsetDateTime.ofInstant(valor, ServicoDeManutencao.FUSO);
	}

	private static String limpo(String texto) {
		return texto == null || texto.isBlank() ? null : texto.strip();
	}

	private static String ateCaracteres(int limite) {
		return "Use até " + milhar(limite) + " caracteres";
	}

	private static String minuscula(String texto) {
		return texto.isEmpty() ? texto
				: texto.substring(0, 1).toLowerCase(Locale.forLanguageTag("pt-BR")) + texto.substring(1);
	}

	private static Alteracao nova(String campo, String valor) {
		return new Alteracao(campo, null, valor, false);
	}

	private static void seMudou(List<Alteracao> alteracoes, String campo, String antes, String depois) {
		if (!Objects.equals(antes, depois)) {
			alteracoes.add(new Alteracao(campo, antes, depois, false));
		}
	}

	private static BigDecimal arredondar(BigDecimal valor) {
		return valor == null ? null : valor.setScale(2, RoundingMode.HALF_UP);
	}

	/** Valores do histórico sem formatação ("860.00", "2026-10-08T21:00:00Z"). */
	private static String texto(Object valor) {
		if (valor instanceof BigDecimal b) {
			return b.setScale(2, RoundingMode.HALF_UP).toPlainString();
		}
		return valor == null ? null : valor.toString();
	}

	private static String milhar(int valor) {
		return NumberFormat.getIntegerInstance(Locale.forLanguageTag("pt-BR")).format(valor);
	}

}
