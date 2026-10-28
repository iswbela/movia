package br.com.movia.viagens.internal;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.viagens.DisponibilidadeParaViagens;
import br.com.movia.viagens.DisponibilidadeParaViagens.Horario;
import br.com.movia.viagens.DisponibilidadeParaViagens.Opcao;
import br.com.movia.viagens.EdicaoDeViagens;
import br.com.movia.viagens.GravacaoDeViagens;
import br.com.movia.viagens.GravacaoDeViagens.Campo;
import br.com.movia.viagens.GravacaoDeViagens.Gravada;
import br.com.movia.viagens.GravacaoDeViagens.Mudanca;
import br.com.movia.viagens.GravacaoDeViagens.Referencia;
import br.com.movia.viagens.RecusaNaViagem;
import br.com.movia.viagens.VeiculoOuMotoristaAlterado;

/**
 * Criar, editar a marcada e corrigir a concluída (demanda 018d). As regras de cada campo (RN-1, RN-6 e
 * RN-8) são conferidas aqui; a edição e a correção gravam pelo caminho das viagens
 * ({@link GravacaoNoBanco#alterar}), que trava a linha, sobe a versão e registra no histórico. Veículo e
 * motorista passam pela {@link DisponibilidadeParaViagens}, que o módulo {@code escala} implementa.
 */
@Service
class ServicoDeEdicao implements EdicaoDeViagens {

	static final String ALTERADA_POR_OUTRA_PESSOA = "Esta viagem foi alterada por outra pessoa enquanto você editava."
			+ " Feche e abra de novo para ver a versão atual.";
	static final String TRECHOS = "Esta viagem trocou de ônibus no meio. Os trechos não são corrigidos aqui.";
	/** O operador escolhido não tem o cargo Motorista (051b, RN-8). */
	static final String ESCOLHA_UM_MOTORISTA = "Escolha um motorista.";
	private static final Set<Perfil> ALTERAM = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.TRAFEGO);
	private static final int OBSERVACAO_MAXIMA = 500;
	private static final int DIA_INTEIRO = 24 * 60;
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final GravacaoNoBanco gravacao;
	private final RegistroDeHistorico registro;
	private final ContratosDaEmpresa contratos;
	private final LinhasDaEmpresa linhas;
	private final ObjectProvider<DisponibilidadeParaViagens> disponibilidade;
	private final ApplicationEventPublisher eventos;

	ServicoDeEdicao(JdbcClient jdbc, TransactionTemplate transacao, GravacaoNoBanco gravacao,
			RegistroDeHistorico registro, ContratosDaEmpresa contratos, LinhasDaEmpresa linhas,
			ObjectProvider<DisponibilidadeParaViagens> disponibilidade, ApplicationEventPublisher eventos) {
		this.eventos = eventos;
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.gravacao = gravacao;
		this.registro = registro;
		this.contratos = contratos;
		this.linhas = linhas;
		this.disponibilidade = disponibilidade;
	}

	// --- opções do painel ---

	record TurnoDaNova(UUID id, String codigo, String inicio, String fim) {
	}

	/**
	 * @param duracaoMin nula: a chegada é obrigatória (RN-1)
	 * @param km os km por viagem do cadastro da linha, para "11 km" no painel (032b, RN-22); nulo sem
	 * @param ativa a linha desativada (014d, RN-15) não aparece para escolher; vem só para a viagem que já
	 *        é dela continuar mostrando a linha na edição
	 */
	record LinhaDaNova(UUID id, String codigo, String nome, Integer duracaoMin, java.math.BigDecimal km,
			boolean ativa) {
	}

	/** Um contrato que não terminou, com a vigência para a tela filtrar pela data (RN-1). */
	record ContratoDaNova(UUID id, String numero, String cliente, LocalDate vigenciaInicio, LocalDate vigenciaFim,
			List<TurnoDaNova> turnos, List<LinhaDaNova> linhas) {
	}

	/** Os contratos não encerrados, com os turnos e as linhas, para o painel (RN-1). */
	List<ContratoDaNova> opcoes() {
		exigirPerfil();
		return transacao.execute(s -> {
			List<LinhasDaEmpresa.Resumo> todas = linhas.listar(null);
			List<ContratoDaNova> lista = new ArrayList<>();
			for (ContratosDaEmpresa.Resumo c : contratos.listar()) {
				if (c.situacao() == ContratosDaEmpresa.Situacao.ENCERRADO) {
					continue;
				}
				List<TurnoDaNova> turnos = jdbc.sql("""
						select id, codigo, inicio, fim from movia.contrato_turno where contrato_id = ? order by ordem""")
					.param(c.id())
					.query((rs, i) -> new TurnoDaNova(rs.getObject("id", UUID.class), rs.getString("codigo"),
							hhmm(rs.getObject("inicio", LocalTime.class)), hhmm(rs.getObject("fim", LocalTime.class))))
					.list();
				List<LinhaDaNova> doContrato = todas.stream()
					.filter(l -> c.id().equals(l.contratoId()))
					.map(l -> new LinhaDaNova(l.id(), l.codigo(), l.nome(), l.duracaoMin(), l.kmPorViagem(),
							l.ativa()))
					.toList();
				lista.add(new ContratoDaNova(c.id(), c.numero(), c.cliente(), c.vigenciaInicio(), c.vigenciaFim(),
						turnos, doContrato));
			}
			return lista;
		});
	}

	/**
	 * Uma opção da lista com o que o cartão de sugestão mostra (032b, RN-22): "Van 1018" / "16 lug. · 2024" no
	 * ônibus e "CNH D" no motorista. Os campos da {@link Opcao} continuam com os mesmos nomes (018d).
	 * @param tipo {@code onibus}, {@code micro} ou {@code van}; nulo no motorista
	 * @param cnh a categoria da CNH; nula no ônibus
	 */
	record Sugestao(UUID id, String rotulo, DisponibilidadeParaViagens.Grupo grupo, String descricao, String motivo,
			String recusa, String tipo, Integer lugares, Integer ano, String cnh) {
	}

	private record Cadastro(String tipo, Integer lugares, Integer ano, String cnh) {
	}

	/** As opções de veículo ou motorista para o horário (RN-3); os desativados não aparecem. */
	List<Sugestao> sugestoes(boolean veiculo, Horario horario) {
		exigirPerfil();
		if (horario.data() == null || hora(horario.saida()) == null || hora(horario.chegada()) == null) {
			throw new RecusaNaViagem(422, "saidaPrevista", "Informe a data, a saída e a chegada.");
		}
		DisponibilidadeParaViagens d = fonte();
		return transacao.execute(s -> {
			Map<UUID, Cadastro> cadastros = new java.util.HashMap<>();
			if (veiculo) {
				jdbc.sql("select id, tipo, lugares, ano from movia.veiculo")
					.query(rs -> {
						cadastros.put(rs.getObject("id", UUID.class),
								new Cadastro(rs.getString("tipo"), rs.getInt("lugares"), rs.getInt("ano"), null));
					});
			}
			else {
				jdbc.sql("select id, cnh_categoria from movia.motorista")
					.query(rs -> {
						cadastros.put(rs.getObject("id", UUID.class),
								new Cadastro(null, null, null, rs.getString("cnh_categoria")));
					});
			}
			Cadastro vazio = new Cadastro(null, null, null, null);
			List<Sugestao> lista = (veiculo ? d.veiculos(horario) : d.motoristas(horario)).stream()
				.filter(Opcao::ativo)
				.map(o -> {
					Cadastro c = cadastros.getOrDefault(o.id(), vazio);
					return new Sugestao(o.id(), o.rotulo(), o.grupo(), o.descricao(), o.motivo(), o.recusa(), c.tipo(),
							c.lugares(), c.ano(), c.cnh());
				})
				.toList();
			return veiculo ? onibusPelaLotacao(lista, horario) : lista;
		});
	}

	/**
	 * 032b, RN-11: entre os ônibus sugeridos, o padrão da linha no turno continua primeiro (018d, RN-3); os
	 * outros vêm pelos lugares mais próximos dos passageiros previstos e pelo prefixo, como os cartões do
	 * design. Os outros grupos ficam na ordem de antes.
	 */
	private List<Sugestao> onibusPelaLotacao(List<Sugestao> lista, Horario horario) {
		UUID padrao = horario.linha() == null ? null
				: linhas.buscar(horario.linha())
					.flatMap(l -> l.escalaPadrao().stream().filter(e -> e.turnoId().equals(horario.turno())).findFirst())
					.map(LinhasDaEmpresa.EscalaDoTurno::veiculoId)
					.orElse(null);
		int passageiros = horario.passageiros() == null ? 0 : horario.passageiros();
		java.util.Comparator<Sugestao> ordem = java.util.Comparator
			.comparing((Sugestao o) -> !o.id().equals(padrao))
			.thenComparingInt(o -> o.lugares() == null ? Integer.MAX_VALUE : Math.abs(o.lugares() - passageiros))
			.thenComparing(Sugestao::rotulo);
		List<Sugestao> sugeridos = lista.stream()
			.filter(o -> o.grupo() == DisponibilidadeParaViagens.Grupo.SUGERIDO)
			.sorted(ordem)
			.toList();
		List<Sugestao> todas = new ArrayList<>(sugeridos);
		lista.stream().filter(o -> o.grupo() != DisponibilidadeParaViagens.Grupo.SUGERIDO).forEach(todas::add);
		return todas;
	}

	// --- criar (RN-1 a RN-5) ---

	@Override
	public Criada criar(NovaViagem n) {
		exigirPerfil();
		if (n == null) {
			throw new RecusaNaViagem(422, "tipo", "Escolha o tipo.");
		}
		if (!"extra".equals(n.tipo()) && !"regular".equals(n.tipo())) {
			throw new RecusaNaViagem(422, "tipo", "Escolha o tipo: extra ou regular avulsa.");
		}
		if (n.contratoId() == null) {
			throw new RecusaNaViagem(422, "contrato", "Escolha o cliente e o contrato.");
		}
		return transacao.execute(s -> {
			ContratosDaEmpresa.Contrato contrato = contratos.buscar(n.contratoId())
				.orElseThrow(() -> new RecusaNaViagem(422, "contrato", "Contrato não encontrado."));
			Planejado p = planejar(contrato, n.linhaId(), n.turnoId(), n.sentido(), n.data(), n.saidaPrevista(),
					n.chegadaPrevista(), n.passageirosPrevistos(), n.observacao());
			conferirASaidaDeHoje(p);
			Horario horario = new Horario(null, p.data(), p.saida(), p.chegada(), p.passageiros(), p.linha().id(),
					p.turno().id());
			Referencia veiculo = escolhido(n.veiculoId(), horario, true);
			Referencia motorista = escolhido(n.motoristaId(), horario, false);

			int numero = proximoNumero(p.data());
			UUID id = UUID.randomUUID();
			String autor = UsuarioLogado.atual().map(UsuarioLogado::nome).orElse("Sistema");
			jdbc.sql("""
					insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, tipo,
					    status, saida_prevista, chegada_prevista, veiculo_id, motorista_id, passageiros_previstos,
					    km_previsto, observacao, criada_por, criado_em)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, 'programada', ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
				.param(id)
				.param(EmpresaContexto.atual().orElseThrow())
				.param(p.data())
				.param(numero)
				.param(contrato.id())
				.param(p.linha().id())
				.param(p.turno().id())
				.param(p.sentido())
				.param(n.tipo())
				.param(GravacaoNoBanco.instante(p.data(), p.saida(), null))
				.param(GravacaoNoBanco.instante(p.data(), p.chegada(), p.saida()))
				.param(veiculo == null ? null : veiculo.id())
				.param(motorista == null ? null : motorista.id())
				.param(p.passageiros())
				.param(p.kmPrevisto())
				.param(p.observacao())
				.param(autor)
				.param(gravacao.agora())
				.update();

			String numeroTexto = String.format("%03d", numero);
			List<HistoricoDeRegistros.Alteracao> campos = new ArrayList<>();
			preenchido(campos, "tipo", n.tipo());
			preenchido(campos, Campo.DATA.noHistorico(), p.data());
			preenchido(campos, Campo.NUMERO.noHistorico(), numeroTexto);
			preenchido(campos, Campo.LINHA.noHistorico(), p.linha());
			preenchido(campos, Campo.TURNO.noHistorico(), p.turno());
			preenchido(campos, Campo.SENTIDO.noHistorico(), p.sentido());
			preenchido(campos, Campo.SAIDA_PREVISTA.noHistorico(), p.saida());
			preenchido(campos, Campo.CHEGADA_PREVISTA.noHistorico(), p.chegada());
			preenchido(campos, Campo.PASSAGEIROS_PREVISTOS.noHistorico(), p.passageiros());
			preenchido(campos, Campo.VEICULO.noHistorico(), veiculo);
			preenchido(campos, Campo.MOTORISTA.noHistorico(), motorista);
			preenchido(campos, Campo.OBSERVACAO.noHistorico(), p.observacao());
			registro.registrar(GravacaoDeViagens.ENTIDADE, id, Operacao.CRIACAO, campos, Map.of("acao", "criacao"),
					null);
			return new Criada(id, numeroTexto, p.data());
		});
	}

	// --- editar a marcada (RN-6 e RN-7) ---

	@Override
	public Editada editar(UUID viagem, Edicao e) {
		exigirPerfil();
		if (e == null) {
			throw new RecusaNaViagem(422, "Nada para salvar.");
		}
		// Uma transação só: a edição e o registro das trocas de hoje na escala (015c) vão juntos.
		return transacao.execute(s -> editarNaTransacao(viagem, e));
	}

	private Editada editarNaTransacao(UUID viagem, Edicao e) {
		Object[] depois = new Object[2];
		List<VeiculoOuMotoristaAlterado> trocas = new ArrayList<>();
		boolean mudou = gravacao.alterar(viagem, Operacao.ALTERACAO, g -> {
			trocas.clear();
			if (!SituacaoDaViagem.marcada(g.status(), g.data(), gravacao.hoje())) {
				throw new RecusaNaViagem(409, "Esta viagem não pode mais ser editada (agora: " + situacao(g)
						+ "). Feche e abra de novo para ver a situação atual.");
			}
			conferirVersao(g, e.versao());
			ContratosDaEmpresa.Contrato contrato = contratos.buscar(g.contratoId())
				.orElseThrow(() -> new RecusaNaViagem(404, "Viagem não encontrada."));
			UUID linhaId = e.linhaId();
			// A chegada só é recalculada pela linha quando a saída ou a linha mudam: a da massa fica como está.
			boolean mesmaSaidaELinha = Objects.equals(e.saidaPrevista(), g.saidaPrevista())
					&& Objects.equals(linhaId, g.linha().id());
			Planejado p = planejar(contrato, linhaId, e.turnoId(), e.sentido(), e.data(), e.saidaPrevista(),
					e.chegadaPrevista(), e.passageirosPrevistos(), e.observacao(),
					mesmaSaidaELinha ? g.chegadaPrevista() : null);
			// 032b, RN-13: só quando a data ou a saída mudam; a marcada de hoje que atrasou continua editável.
			if (!p.data().equals(g.data()) || !p.saida().equals(g.saidaPrevista())) {
				conferirASaidaDeHoje(p);
			}
			Horario horario = new Horario(g.id(), p.data(), p.saida(), p.chegada(), p.passageiros(), p.linha().id(),
					p.turno().id());
			boolean outroHorario = !p.data().equals(g.data()) || !p.saida().equals(g.saidaPrevista())
					|| !p.chegada().equals(g.chegadaPrevista());
			Referencia veiculo = outroHorario || !Objects.equals(e.veiculoId(), id(g.veiculo()))
					? escolhido(e.veiculoId(), horario, true) : g.veiculo();
			Referencia motorista = outroHorario || !Objects.equals(e.motoristaId(), id(g.motorista()))
					? escolhido(e.motoristaId(), horario, false) : g.motorista();

			String numero = g.numero();
			if (!p.data().equals(g.data()) && numeroOcupado(p.data(), Integer.parseInt(g.numero()), g.id())) {
				numero = String.format("%03d", proximoNumero(p.data()));
			}
			Map<Campo, Object> campos = new LinkedHashMap<>();
			campos.put(Campo.DATA, p.data());
			campos.put(Campo.NUMERO, numero);
			campos.put(Campo.LINHA, p.linha());
			campos.put(Campo.TURNO, p.turno());
			campos.put(Campo.SENTIDO, p.sentido());
			campos.put(Campo.SAIDA_PREVISTA, p.saida());
			campos.put(Campo.CHEGADA_PREVISTA, p.chegada());
			campos.put(Campo.PASSAGEIROS_PREVISTOS, p.passageiros());
			campos.put(Campo.VEICULO, veiculo);
			campos.put(Campo.MOTORISTA, motorista);
			campos.put(Campo.OBSERVACAO, p.observacao());
			depois[0] = numero;
			depois[1] = p.data();
			// Troca de veículo ou motorista numa viagem de hoje: entra em "Enviar alterações" (015c). Tirar
			// (ficar "a definir") não é troca a enviar.
			LocalDate hoje = gravacao.hoje();
			if (g.data().equals(hoje) && p.data().equals(hoje)) {
				UUID acao = UUID.randomUUID();
				if (veiculo != null && !Objects.equals(veiculo.id(), id(g.veiculo()))) {
					trocas.add(new VeiculoOuMotoristaAlterado(acao, g.id(), hoje, "veiculo", g.veiculo(), veiculo));
				}
				if (motorista != null && !Objects.equals(motorista.id(), id(g.motorista()))) {
					trocas.add(new VeiculoOuMotoristaAlterado(acao, g.id(), hoje, "motorista", g.motorista(),
							motorista));
				}
			}
			return new Mudanca(campos, null, Map.of("acao", "edicao"));
		});
		if (mudou) {
			trocas.forEach(eventos::publishEvent);
		}
		return new Editada(mudou, (String) depois[0], (LocalDate) depois[1]);
	}

	// --- corrigir a concluída (RN-8 a RN-10) ---

	@Override
	public Corrigida corrigir(UUID viagem, Correcao c) {
		exigirPerfil();
		if (c == null) {
			throw new RecusaNaViagem(422, "motivo", "Informe o motivo.");
		}
		int[] atraso = new int[1];
		boolean mudou = gravacao.alterar(viagem, Operacao.ALTERACAO, g -> {
			if (!"concluida".equals(g.status())) {
				throw new RecusaNaViagem(409, "Esta viagem não pode ser corrigida (agora: " + situacao(g)
						+ "). Feche e abra de novo para ver a situação atual.");
			}
			conferirVersao(g, c.versao());
			String motivo;
			try {
				motivo = GravacaoNoBanco.motivo(c.motivo(), 3);
			}
			catch (RecusaNaViagem r) {
				throw new RecusaNaViagem(r.status(), "motivo", r.getMessage());
			}
			catch (br.com.movia.auditoria.MotivoObrigatorioException m) {
				throw new RecusaNaViagem(422, "motivo", "Informe o motivo.");
			}
			String saidaReal = horaOuNula(c.saidaReal(), "saidaReal", "Informe a saída real em HH:mm.");
			String chegadaReal = horaOuNula(c.chegadaReal(), "chegadaReal", "Informe a chegada real em HH:mm.");
			if (c.passageirosEmbarcados() != null && (c.passageirosEmbarcados() < 0 || c.passageirosEmbarcados() > 999)) {
				throw new RecusaNaViagem(422, "passageirosEmbarcados", "Informe de 0 a 999 passageiros.");
			}
			if (c.kmInicial() != null && c.kmInicial() < 0 || c.kmFinal() != null && c.kmFinal() < 0) {
				throw new RecusaNaViagem(422, c.kmInicial() != null && c.kmInicial() < 0 ? "kmInicial" : "kmFinal",
						"O km não pode ser negativo.");
			}
			if (c.kmInicial() != null && c.kmFinal() != null && c.kmFinal() < c.kmInicial()) {
				throw new RecusaNaViagem(422, "kmFinal", "O km final precisa ser maior ou igual ao inicial.");
			}
			String observacao = observacao(c.observacao());

			// RN-10: com trechos, ônibus e km ficam como estão.
			boolean comTrechos = jdbc.sql("select count(*) from movia.viagem_trecho where viagem_id = ?")
				.param(g.id())
				.query(Integer.class)
				.single() > 0;
			if (comTrechos && (!Objects.equals(c.veiculoId(), id(g.veiculo()))
					|| !Objects.equals(c.kmInicial(), g.kmInicial()) || !Objects.equals(c.kmFinal(), g.kmFinal()))) {
				throw new RecusaNaViagem(422, "veiculo", TRECHOS);
			}
			Referencia veiculo = Objects.equals(c.veiculoId(), id(g.veiculo())) ? g.veiculo()
					: cadastro(c.veiculoId(), "select prefixo from movia.veiculo where id = ?", "veiculo",
							"Ônibus não encontrado.");
			Referencia motorista = Objects.equals(c.motoristaId(), id(g.motorista())) ? g.motorista()
					: motoristaQueDirige(c.motoristaId());

			// RN-9: com a chegada real corrigida, o atraso é recalculado; sem ela, ou sem mudar os horários reais,
			// fica o gravado (as viagens de setembro da massa não têm chegada real).
			boolean outrosHorarios = !Objects.equals(chegadaReal, g.chegadaReal())
					|| !Objects.equals(saidaReal, g.saidaReal());
			int novoAtraso = chegadaReal != null && g.chegadaPrevista() != null && outrosHorarios
					? atraso(g.saidaPrevista(), g.chegadaPrevista(), saidaReal, chegadaReal) : g.atrasoMin();
			atraso[0] = novoAtraso;

			Map<String, String> detalhe = new LinkedHashMap<>();
			detalhe.put("acao", "correcao");
			gravacao.ciencia(g, Boolean.TRUE.equals(c.cienteDaMedicao())).ifPresent(m -> detalhe.put("medicao", m));
			Map<Campo, Object> campos = new LinkedHashMap<>();
			campos.put(Campo.SAIDA_REAL, saidaReal);
			campos.put(Campo.CHEGADA_REAL, chegadaReal);
			campos.put(Campo.PASSAGEIROS_EMBARCADOS, c.passageirosEmbarcados());
			campos.put(Campo.VEICULO, veiculo);
			campos.put(Campo.MOTORISTA, motorista);
			campos.put(Campo.KM_INICIAL, c.kmInicial());
			campos.put(Campo.KM_FINAL, c.kmFinal());
			campos.put(Campo.OBSERVACAO, observacao);
			campos.put(Campo.ATRASO_MIN, novoAtraso);
			return new Mudanca(campos, motivo, detalhe);
		});
		return new Corrigida(mudou, atraso[0]);
	}

	// --- regras dos campos ---

	/** Os campos de horário e de linha já conferidos (RN-1). */
	private record Planejado(LocalDate data, Referencia linha, Referencia turno, String sentido, String saida,
			String chegada, Integer passageiros, String observacao, java.math.BigDecimal kmPrevisto) {
	}

	private Planejado planejar(ContratosDaEmpresa.Contrato contrato, UUID linhaId, UUID turnoId, String sentido,
			LocalDate data, String saida, String chegada, Integer passageiros, String observacao) {
		return planejar(contrato, linhaId, turnoId, sentido, data, saida, chegada, passageiros, observacao, null);
	}

	/**
	 * @param chegadaGravada na linha com duração, a chegada que fica quando a saída e a linha não mudam (a
	 *        edição não recalcula a da massa); nula para calcular saída + duração
	 */
	private Planejado planejar(ContratosDaEmpresa.Contrato contrato, UUID linhaId, UUID turnoId, String sentido,
			LocalDate data, String saida, String chegada, Integer passageiros, String observacao,
			String chegadaGravada) {
		if (data == null) {
			throw new RecusaNaViagem(422, "data", "Informe a data.");
		}
		if (data.isBefore(gravacao.hoje())) {
			throw new RecusaNaViagem(422, "data", "A data precisa ser de hoje em diante.");
		}
		if (contrato.vigenciaInicio() != null && data.isBefore(contrato.vigenciaInicio())
				|| contrato.vigenciaFim() != null && data.isAfter(contrato.vigenciaFim())) {
			throw new RecusaNaViagem(422, "contrato", "O contrato " + contrato.numero() + " não está vigente em "
					+ DATA.format(data) + ".");
		}
		LinhasDaEmpresa.Linha linha = (linhaId == null ? Optional.<LinhasDaEmpresa.Linha>empty() : linhas.buscar(linhaId))
			.filter(l -> contrato.id().equals(l.contratoId()))
			.orElseThrow(() -> new RecusaNaViagem(422, "linha", "Escolha uma linha do contrato."));
		Referencia turno = (turnoId == null ? Optional.<Referencia>empty()
				: jdbc.sql("select codigo from movia.contrato_turno where id = ? and contrato_id = ?")
					.param(turnoId)
					.param(contrato.id())
					.query(String.class)
					.optional()
					.map(codigo -> new Referencia(turnoId, codigo)))
			.orElseThrow(() -> new RecusaNaViagem(422, "turno", "Escolha um turno do contrato."));
		if (!"ida".equals(sentido) && !"volta".equals(sentido)) {
			throw new RecusaNaViagem(422, "sentido", "Escolha ida ou volta.");
		}
		LocalTime s = hora(saida);
		if (s == null) {
			throw new RecusaNaViagem(422, "saidaPrevista", "Informe a saída em HH:mm.");
		}
		String chegou;
		if (linha.duracaoMin() != null && chegadaGravada != null) {
			chegou = chegadaGravada;
		}
		else if (linha.duracaoMin() != null) {
			chegou = hhmm(s.plusMinutes(linha.duracaoMin()));
		}
		else {
			LocalTime c = hora(chegada);
			if (c == null) {
				throw new RecusaNaViagem(422, "chegadaPrevista", "Informe a chegada em HH:mm.");
			}
			if (c.equals(s)) {
				throw new RecusaNaViagem(422, "chegadaPrevista", "A chegada precisa ser diferente da saída.");
			}
			chegou = hhmm(c);
		}
		if (passageiros == null || passageiros < 1 || passageiros > 99) {
			throw new RecusaNaViagem(422, "passageirosPrevistos", "Informe de 1 a 99 passageiros previstos.");
		}
		return new Planejado(data, new Referencia(linha.id(), linha.codigo()), turno, sentido, hhmm(s), chegou,
				passageiros, observacao(observacao), linha.kmPorViagem());
	}

	/**
	 * 032b, RN-13: a viagem de hoje precisa sair depois da hora atual, como a dica do painel ("Para hoje, a
	 * saída precisa ser depois das 06:40.").
	 */
	private void conferirASaidaDeHoje(Planejado p) {
		if (!p.data().equals(gravacao.hoje())) {
			return;
		}
		LocalTime agora = gravacao.agora()
			.atZoneSameInstant(ServicoDeViagens.FUSO)
			.toLocalTime()
			.truncatedTo(java.time.temporal.ChronoUnit.MINUTES);
		if (!hora(p.saida()).isAfter(agora)) {
			throw new RecusaNaViagem(422, "saidaPrevista",
					"Para hoje, a saída precisa ser depois das " + hhmm(agora) + ".");
		}
	}

	/** RN-3 e RN-4: o escolhido tem de estar entre as opções da empresa e poder ser escolhido. */
	private Referencia escolhido(UUID id, Horario horario, boolean veiculo) {
		if (id == null) {
			return null;
		}
		DisponibilidadeParaViagens d = fonte();
		List<Opcao> opcoes = veiculo ? d.veiculos(horario) : d.motoristas(horario);
		String campo = veiculo ? "veiculo" : "motorista";
		Opcao o = opcoes.stream()
			.filter(x -> x.id().equals(id))
			.findFirst()
			.orElseThrow(() -> !veiculo && operadorQueNaoDirige(id)
					? new RecusaNaViagem(422, campo, ESCOLHA_UM_MOTORISTA)
					: new RecusaNaViagem(422, campo, veiculo ? "Ônibus não encontrado." : "Motorista não encontrado."));
		if (o.recusa() != null) {
			throw new RecusaNaViagem(422, campo, o.recusa());
		}
		return new Referencia(o.id(), o.rotulo());
	}

	private DisponibilidadeParaViagens fonte() {
		DisponibilidadeParaViagens d = disponibilidade.getIfAvailable();
		if (d == null) {
			throw new RecusaNaViagem(422, "Não foi possível conferir quem está livre. Tente de novo.");
		}
		return d;
	}

	/** O próximo numeroTexto do dia: o maior, contando as excluídas, mais 1 (RN-2). Trava o dia até o fim da transação. */
	private int proximoNumero(LocalDate dia) {
		travarODia(dia);
		return jdbc.sql("select coalesce(max(numero), 0) + 1 from movia.viagem where data = ?")
			.param(dia)
			.query(Integer.class)
			.single();
	}

	private boolean numeroOcupado(LocalDate dia, int numero, UUID propria) {
		travarODia(dia);
		return jdbc.sql("select count(*) from movia.viagem where data = ? and numero = ? and id <> ?")
			.param(dia)
			.param(numero)
			.param(propria)
			.query(Integer.class)
			.single() > 0;
	}

	/** Duas criações no mesmo dia da mesma empresa esperam uma a outra: o numeroTexto não se repete. */
	private void travarODia(LocalDate dia) {
		jdbc.sql("select 1 from (select pg_advisory_xact_lock(hashtextextended(?, 0))) t")
			.param("viagem-numero:" + EmpresaContexto.atual().orElseThrow() + ":" + dia)
			.query(Integer.class)
			.list();
	}

	private void conferirVersao(Gravada g, Integer versao) {
		if (versao == null || versao != g.versao()) {
			throw new RecusaNaViagem(409, ALTERADA_POR_OUTRA_PESSOA);
		}
	}

	/** Existe na empresa (RLS); de outra empresa ou inexistente, 422 com o campo. */
	/**
	 * Na correção, o motorista novo também precisa ter o cargo Motorista (051b, RN-8); o que já estava na viagem
	 * continua, mesmo que tenha deixado de ser Motorista (RN-2).
	 */
	private Referencia motoristaQueDirige(UUID id) {
		if (id != null && operadorQueNaoDirige(id)) {
			throw new RecusaNaViagem(422, "motorista", ESCOLHA_UM_MOTORISTA);
		}
		return cadastro(id, "select nome from movia.motorista where id = ?", "motorista", "Motorista não encontrado.");
	}

	/** O id é de um operador do cadastro sem o cargo Motorista (051b, RN-8). */
	private boolean operadorQueNaoDirige(UUID id) {
		return jdbc.sql("select count(*) from movia.motorista where id = ? and not movia.dirige(cargo_id)")
			.param(id)
			.query(Integer.class)
			.single() > 0;
	}

	private Referencia cadastro(UUID id, String sql, String campo, String naoEncontrado) {
		if (id == null) {
			return null;
		}
		return jdbc.sql(sql)
			.param(id)
			.query(String.class)
			.optional()
			.map(rotulo -> new Referencia(id, rotulo))
			.orElseThrow(() -> new RecusaNaViagem(422, campo, naoEncontrado));
	}

	/**
	 * RN-9: a chegada real menos a prevista, em minutos, nunca menor que 0. A chegada antes da saída é do dia
	 * seguinte, como na gravação.
	 */
	static int atraso(String saidaPrevista, String chegadaPrevista, String saidaReal, String chegadaReal) {
		int prevista = minutos(chegadaPrevista);
		if (saidaPrevista != null && prevista < minutos(saidaPrevista)) {
			prevista += DIA_INTEIRO;
		}
		int real = minutos(chegadaReal);
		String referencia = saidaReal != null ? saidaReal : saidaPrevista;
		if (referencia != null && real < minutos(referencia)) {
			real += DIA_INTEIRO;
		}
		return Math.max(0, real - prevista);
	}

	private static int minutos(String hhmm) {
		LocalTime t = LocalTime.parse(hhmm);
		return t.getHour() * 60 + t.getMinute();
	}

	private static String observacao(String texto) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		String limpo = texto.strip();
		if (limpo.length() > OBSERVACAO_MAXIMA) {
			throw new RecusaNaViagem(422, "observacao", "A observação tem no máximo 500 caracteres.");
		}
		return limpo;
	}

	private static String horaOuNula(String texto, String campo, String mensagem) {
		if (texto == null || texto.isBlank()) {
			return null;
		}
		LocalTime t = hora(texto);
		if (t == null) {
			throw new RecusaNaViagem(422, campo, mensagem);
		}
		return hhmm(t);
	}

	/** "HH:mm" (ou "H:mm"); nulo se vazio ou inválido. */
	static LocalTime hora(String texto) {
		if (texto == null || !texto.strip().matches("\\d{1,2}:\\d{2}")) {
			return null;
		}
		try {
			String[] partes = texto.strip().split(":");
			return LocalTime.of(Integer.parseInt(partes[0]), Integer.parseInt(partes[1]));
		}
		catch (java.time.DateTimeException e) {
			return null;
		}
	}

	private static String hhmm(LocalTime t) {
		return t == null ? null : String.format("%02d:%02d", t.getHour(), t.getMinute());
	}

	private static void preenchido(List<HistoricoDeRegistros.Alteracao> campos, String campo, Object valor) {
		if (valor != null) {
			campos.add(new HistoricoDeRegistros.Alteracao(campo, null, valor.toString(), false));
		}
	}

	private static UUID id(Referencia r) {
		return r == null ? null : r.id();
	}

	private static String situacao(Gravada g) {
		String nome = SituacaoDaViagem.nomeDoStatus(g.status());
		return "programada".equals(g.status()) ? nome + " de " + DATA.format(g.data()) : nome;
	}

	/** RN-15: o administrativo só vê; manutenção, motorista e cliente nem veem. */
	private static void exigirPerfil() {
		Perfil perfil = UsuarioLogado.atual().map(UsuarioLogado::perfil).orElse(null);
		if (perfil == null || !ALTERAM.contains(perfil)) {
			throw new RecusaNaViagem(403, "Seu perfil não cria nem altera viagens.");
		}
	}

}
