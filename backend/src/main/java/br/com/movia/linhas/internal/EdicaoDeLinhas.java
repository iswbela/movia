package br.com.movia.linhas.internal;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.linhas.AvisosDaEscalaPadrao;
import br.com.movia.linhas.ViagensMarcadasDasLinhas;
import br.com.movia.linhas.internal.ServicoDeLinhas.Dias;
import br.com.movia.passageiros.PassageirosDaEmpresa;

/**
 * Criar e editar a linha, os pontos, os turnos com a escala padrão e os horários, e desativar e reativar
 * (demanda 014d). Cada gravação roda numa transação na empresa do contexto (RLS), trava a linha, confere a
 * versão que a tela abriu (RN-21), grava tudo ou nada e registra no histórico da entidade {@code linha} só
 * o que mudou (RN-20); sem mudança, nada é gravado. Nenhuma viagem já gerada muda (RN-13): os avisos só
 * contam as Programadas. Contrato, turno, ônibus e motorista são lidos por SQL na empresa do contexto, como
 * as consultas da 014b (débito: trocar pelas consultas públicas quando houver; o módulo {@code contratos}
 * pode passar a depender deste na 014c).
 */
@Service
class EdicaoDeLinhas {

	static final String ENTIDADE = "linha";
	static final String ALTERADA_POR_OUTRA_PESSOA = "Esta linha foi alterada por outra pessoa. Recarregue para ver a versão atual.";
	static final String DESATIVADA = "Linha desativada não pode ser editada. Reative antes.";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final Set<Perfil> ALTERAM = Set.of(Perfil.ADMINISTRADOR, Perfil.DIRETOR, Perfil.TRAFEGO);
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
	private static final BigDecimal KM_MINIMO = new BigDecimal("0.1");
	private static final BigDecimal KM_MAXIMO = new BigDecimal("9999.9");

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final RegistroDeHistorico registro;
	private final HistoricoDeRegistros historicos;
	private final PassageirosDaEmpresa passageiros;
	private final ObjectProvider<ViagensMarcadasDasLinhas> marcadas;
	private final ObjectProvider<AvisosDaEscalaPadrao> avisos;
	private final Clock relogio;

	EdicaoDeLinhas(JdbcClient jdbc, TransactionTemplate transacao, RegistroDeHistorico registro,
			HistoricoDeRegistros historicos, PassageirosDaEmpresa passageiros,
			ObjectProvider<ViagensMarcadasDasLinhas> marcadas, ObjectProvider<AvisosDaEscalaPadrao> avisos,
			Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.registro = registro;
		this.historicos = historicos;
		this.passageiros = passageiros;
		this.marcadas = marcadas;
		this.avisos = avisos;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	// --- o que a tela manda e recebe ---

	/** O painel da linha (RN-1 e RN-3). Na edição, o contrato é ignorado; {@code versao} só na edição. */
	record DadosDaLinha(UUID contratoId, String codigo, String nome, BigDecimal kmPorViagem, Integer duracaoMin,
			LocalDate valeDe, LocalDate valeAte, Integer versao) {
	}

	/**
	 * @param mudou falso quando nada mudou: nada foi gravado
	 * @param aviso "As 8 viagens já marcadas desta linha (até 13/10/2026) não mudam..." (RN-13), ou nulo
	 */
	record Gravada(UUID id, boolean mudou, int versao, String aviso) {
	}

	/** Um ponto da lista editada, na ordem nova (RN-4). {@code id} nulo no ponto incluído. */
	record PontoEditado(UUID id, String nome, Integer minutosAntesDaChegada, BigDecimal latitude,
			BigDecimal longitude) {
	}

	record Pontos(Integer versao, List<PontoEditado> pontos) {
	}

	/** @param dias de 1 (segunda) a 7 (domingo) */
	record HorarioEditado(String sentido, String saida, List<Integer> dias) {
	}

	/** O painel do turno (RN-9 a RN-11): ônibus e motorista padrão (nulos: "a definir") e os horários. */
	record TurnoEditado(Integer versao, UUID veiculoId, UUID motoristaId, List<HorarioEditado> horarios) {
	}

	record Desativacao(Integer versao, String motivo, LocalDate ultimaViagemEm) {
	}

	record ContratoDaOpcao(UUID id, String numero, String cliente, LocalDate vigenciaInicio, LocalDate vigenciaFim,
			String diasDeOperacao, int turnos) {
	}

	/** @param aviso o impedimento de hoje ("na oficina hoje"), que não bloqueia a escolha (RN-9); nulo sem */
	record Escolha(UUID id, String rotulo, String aviso) {
	}

	record Opcoes(List<ContratoDaOpcao> contratos, List<Escolha> veiculos, List<Escolha> motoristas) {
	}

	// --- opções dos painéis ---

	/** Os contratos vigentes ou a iniciar (RN-1) e os ônibus e motoristas ativos com o aviso de hoje (RN-9). */
	Opcoes opcoes() {
		exigirPerfil();
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			List<ContratoDaOpcao> contratos = jdbc.sql("""
					select c.id, c.numero, cl.nome as cliente, c.vigencia_inicio, c.vigencia_fim, c.dias_operacao,
					       (select count(*) from movia.contrato_turno t where t.contrato_id = c.id) as turnos
					  from movia.contrato c join movia.cliente cl on cl.id = c.cliente_id
					 where c.vigencia_fim >= ?
					 order by c.numero""")
				.param(hoje)
				.query((rs, i) -> new ContratoDaOpcao(rs.getObject("id", UUID.class), rs.getString("numero"),
						rs.getString("cliente"), rs.getObject("vigencia_inicio", LocalDate.class),
						rs.getObject("vigencia_fim", LocalDate.class), rs.getString("dias_operacao"), rs.getInt("turnos")))
				.list();
			AvisosDaEscalaPadrao fonte = avisos.getIfAvailable();
			Map<UUID, String> deVeiculos = fonte == null ? Map.of() : fonte.veiculos(hoje);
			Map<UUID, String> deMotoristas = fonte == null ? Map.of() : fonte.motoristas(hoje);
			List<Escolha> veiculos = jdbc.sql("select id, prefixo from movia.veiculo where ativo order by prefixo")
				.query((rs, i) -> escolha(rs.getObject("id", UUID.class), rs.getString("prefixo"), deVeiculos))
				.list();
			// Só quem tem o cargo Motorista pode ser o motorista padrão (051b, RN-1).
			List<Escolha> motoristas = jdbc
				.sql("select id, nome from movia.motorista where ativo and movia.dirige(cargo_id) order by nome")
				.query((rs, i) -> escolha(rs.getObject("id", UUID.class), rs.getString("nome"), deMotoristas))
				.list();
			return new Opcoes(contratos, veiculos, motoristas);
		});
	}

	private static Escolha escolha(UUID id, String rotulo, Map<UUID, String> impedimentos) {
		String motivo = impedimentos.get(id);
		return new Escolha(id, rotulo, motivo == null ? null : motivo + " hoje");
	}

	// --- linha (RN-1 a RN-3) ---

	Gravada criar(DadosDaLinha d) {
		exigirPerfil();
		if (d == null || d.contratoId() == null) {
			throw new RecusaNaLinha(422, "contrato", "Escolha o contrato.");
		}
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			Contrato contrato = jdbc.sql("""
					select id, numero, vigencia_inicio, vigencia_fim from movia.contrato where id = ?""")
				.param(d.contratoId())
				.query((rs, i) -> new Contrato(rs.getObject("id", UUID.class), rs.getString("numero"),
						rs.getObject("vigencia_inicio", LocalDate.class), rs.getObject("vigencia_fim", LocalDate.class)))
				.optional()
				.filter(c -> !c.fim().isBefore(hoje))
				.orElseThrow(() -> new RecusaNaLinha(422, "contrato", "Escolha um contrato vigente ou a iniciar."));
			Campos c = validar(d, contrato, null);
			UUID id = UUID.randomUUID();
			jdbc.sql("""
					insert into movia.linha (id, empresa_id, contrato_id, codigo, nome, km_por_viagem, duracao_min,
					    vale_de, vale_ate)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?)""")
				.param(id)
				.param(EmpresaContexto.atual().orElseThrow())
				.param(contrato.id())
				.param(c.codigo())
				.param(c.nome())
				.param(c.km())
				.param(c.duracao())
				.param(c.valeDe())
				.param(c.valeAte())
				.update();
			List<Alteracao> campos = new ArrayList<>();
			campos.add(preenchido("Contrato", contrato.numero()));
			campos.add(preenchido("Código", c.codigo()));
			campos.add(preenchido("Nome", c.nome()));
			campos.add(preenchido("Km por viagem", km(c.km())));
			campos.add(preenchido("Duração", c.duracao() + " min"));
			campos.add(preenchido("Vale de", DATA.format(c.valeDe())));
			campos.add(preenchido("Vale até", valeAte(c.valeAte())));
			registro.registrar(ENTIDADE, id, Operacao.CRIACAO, campos, Map.of());
			return new Gravada(id, true, 0, null);
		});
	}

	Gravada editar(UUID id, DadosDaLinha d) {
		exigirPerfil();
		if (d == null) {
			throw new RecusaNaLinha(422, "codigo", "Informe o código da linha.");
		}
		return transacao.execute(s -> {
			Atual a = travar(id);
			conferir(a, d.versao(), false);
			Contrato contrato = new Contrato(a.contratoId(), a.contrato(), a.vigenciaInicio(), a.vigenciaFim());
			Campos c = validar(d, contrato, id);
			Integer maiorMinuto = jdbc.sql("""
					select max(minutos_antes_chegada) from movia.ponto_embarque
					 where linha_id = ? and removido_em is null""")
				.param(id)
				.query((rs, i) -> (Integer) rs.getObject(1, Integer.class))
				.single();
			if (maiorMinuto != null && maiorMinuto > c.duracao()) {
				throw new RecusaNaLinha(422, "duracaoMin", "Um ponto da linha tem " + maiorMinuto
						+ " min antes da chegada, mais que a duração (" + c.duracao() + " min). Ajuste os pontos antes.");
			}
			List<Alteracao> mudancas = new ArrayList<>();
			mudou(mudancas, "Código", a.codigo(), c.codigo());
			mudou(mudancas, "Nome", a.nome(), c.nome());
			mudou(mudancas, "Km por viagem", km(a.km()), km(c.km()));
			mudou(mudancas, "Duração", a.duracao() == null ? null : a.duracao() + " min", c.duracao() + " min");
			LocalDate valeDeAntes = a.valeDe() == null ? a.vigenciaInicio() : a.valeDe();
			boolean vigencia = !c.valeDe().equals(valeDeAntes) || !Objects.equals(c.valeAte(), a.valeAte());
			mudou(mudancas, "Vale de", DATA.format(valeDeAntes), DATA.format(c.valeDe()));
			mudou(mudancas, "Vale até", valeAte(a.valeAte()), valeAte(c.valeAte()));
			if (mudancas.isEmpty()) {
				return new Gravada(id, false, a.versao(), null);
			}
			jdbc.sql("""
					update movia.linha set codigo = ?, nome = ?, km_por_viagem = ?, duracao_min = ?, vale_de = ?,
					       vale_ate = ?, versao = versao + 1
					 where id = ?""")
				.param(c.codigo())
				.param(c.nome())
				.param(c.km())
				.param(c.duracao())
				.param(c.valeDe())
				.param(c.valeAte())
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, mudancas, Map.of());
			return new Gravada(id, true, a.versao() + 1, vigencia ? avisoDasMarcadas(id) : null);
		});
	}

	private record Contrato(UUID id, String numero, LocalDate inicio, LocalDate fim) {
	}

	private record Campos(String codigo, String nome, BigDecimal km, int duracao, LocalDate valeDe, LocalDate valeAte) {
	}

	/** As regras dos campos da linha (RN-1 e RN-2), na ordem do painel. */
	private Campos validar(DadosDaLinha d, Contrato contrato, UUID propria) {
		String codigo = d.codigo() == null ? "" : d.codigo().strip();
		if (codigo.isEmpty()) {
			throw new RecusaNaLinha(422, "codigo", "Informe o código da linha.");
		}
		if (codigo.length() > 10) {
			throw new RecusaNaLinha(422, "codigo", "O código tem no máximo 10 caracteres.");
		}
		boolean repetido = jdbc.sql("""
				select count(*) from movia.linha where lower(codigo) = lower(?) and (cast(? as uuid) is null or id <> ?)""")
			.param(codigo)
			.param(propria)
			.param(propria)
			.query(Integer.class)
			.single() > 0;
		if (repetido) {
			throw new RecusaNaLinha(422, "codigo", "Já existe a linha " + codigo + " nesta empresa.");
		}
		String nome = d.nome() == null ? "" : d.nome().strip();
		if (nome.isEmpty()) {
			throw new RecusaNaLinha(422, "nome", "Informe o nome da linha.");
		}
		if (nome.length() > 120) {
			throw new RecusaNaLinha(422, "nome", "O nome tem no máximo 120 caracteres.");
		}
		BigDecimal km = d.kmPorViagem();
		if (km == null || km.stripTrailingZeros().scale() > 1 || km.compareTo(KM_MINIMO) < 0
				|| km.compareTo(KM_MAXIMO) > 0) {
			throw new RecusaNaLinha(422, "kmPorViagem", "Informe o km por viagem, de 0,1 a 9.999,9.");
		}
		if (d.duracaoMin() == null || d.duracaoMin() < 1 || d.duracaoMin() > 600) {
			throw new RecusaNaLinha(422, "duracaoMin", "Informe a duração, de 1 a 600 minutos.");
		}
		if (d.valeDe() == null) {
			throw new RecusaNaLinha(422, "valeDe", "Informe a data “Vale de”.");
		}
		if (d.valeAte() != null && d.valeAte().isBefore(d.valeDe())) {
			throw new RecusaNaLinha(422, "valeAte", "“Vale até” não pode ser antes de “Vale de”.");
		}
		boolean fora = d.valeDe().isBefore(contrato.inicio()) || d.valeDe().isAfter(contrato.fim())
				|| d.valeAte() != null && d.valeAte().isAfter(contrato.fim());
		if (fora) {
			throw new RecusaNaLinha(422, d.valeDe().isBefore(contrato.inicio()) || d.valeDe().isAfter(contrato.fim())
					? "valeDe" : "valeAte", "A linha precisa valer dentro da vigência do contrato ("
							+ DATA.format(contrato.inicio()) + " a " + DATA.format(contrato.fim()) + ").");
		}
		return new Campos(codigo, nome, km.setScale(1, java.math.RoundingMode.UNNECESSARY), d.duracaoMin(), d.valeDe(),
				d.valeAte());
	}

	// --- pontos (RN-4 a RN-7) ---

	private record PontoGravado(UUID id, int ordem, String nome, int minutos, BigDecimal latitude,
			BigDecimal longitude) {
	}

	Gravada salvarPontos(UUID id, Pontos p) {
		exigirPerfil();
		List<PontoEditado> novos = p == null || p.pontos() == null ? List.of() : p.pontos();
		return transacao.execute(s -> {
			Atual a = travar(id);
			conferir(a, p == null ? null : p.versao(), false);
			List<PontoGravado> antes = jdbc.sql("""
					select id, ordem, nome, minutos_antes_chegada, latitude, longitude from movia.ponto_embarque
					 where linha_id = ? and removido_em is null order by ordem""")
				.param(id)
				.query((rs, i) -> new PontoGravado(rs.getObject("id", UUID.class), rs.getInt("ordem"),
						rs.getString("nome"), rs.getInt("minutos_antes_chegada"), rs.getBigDecimal("latitude"),
						rs.getBigDecimal("longitude")))
				.list();
			List<PontoGravado> depois = validarPontos(novos, antes, a.duracao());
			Map<UUID, PontoGravado> porId = antes.stream().collect(Collectors.toMap(PontoGravado::id, Function.identity()));
			Set<UUID> ficam = depois.stream().map(PontoGravado::id).filter(Objects::nonNull).collect(Collectors.toSet());
			List<PontoGravado> saem = antes.stream().filter(x -> !ficam.contains(x.id())).toList();

			// RN-6: ponto com passageiros ativos não sai; o número vem do banco.
			if (!saem.isEmpty()) {
				Map<Integer, Long> porOrdem = passageiros.daLinha(id)
					.stream()
					.collect(Collectors.groupingBy(PassageirosDaEmpresa.Passageiro::pontoOrdem, Collectors.counting()));
				for (PontoGravado x : saem) {
					long n = porOrdem.getOrDefault(x.ordem(), 0L);
					if (n > 0) {
						throw new RecusaNaLinha(422, "pontos", "O ponto " + x.nome() + " tem " + n
								+ (n == 1 ? " passageiro" : " passageiros")
								+ ". Ele só sai da linha quando não houver passageiros nele.");
					}
				}
			}

			List<Alteracao> mudancas = new ArrayList<>();
			for (int i = 0; i < depois.size(); i++) {
				PontoGravado novo = depois.get(i);
				if (novo.id() == null) {
					mudancas.add(preenchido("Ponto incluído", novo.nome() + " (posição " + (i + 1) + ")"));
					continue;
				}
				PontoGravado velho = porId.get(novo.id());
				mudou(mudancas, "Ponto renomeado", velho.nome(), novo.nome());
				mudou(mudancas, "Minutos antes da chegada de " + novo.nome(), velho.minutos() + " min",
						novo.minutos() + " min");
				mudou(mudancas, "Coordenadas de " + novo.nome(), coordenadas(velho), coordenadas(novo));
			}
			for (PontoGravado x : saem) {
				mudancas.add(new Alteracao("Ponto removido", x.nome(), null, false));
			}
			List<UUID> ordemAntes = antes.stream().map(PontoGravado::id).filter(ficam::contains).toList();
			List<UUID> ordemDepois = depois.stream().map(PontoGravado::id).filter(Objects::nonNull).toList();
			if (!ordemAntes.equals(ordemDepois)) {
				mudancas.add(new Alteracao("Ordem dos pontos",
						String.join(", ", antes.stream().map(PontoGravado::nome).toList()),
						String.join(", ", depois.stream().map(PontoGravado::nome).toList()), false));
			}
			if (mudancas.isEmpty()) {
				return new Gravada(id, false, a.versao(), null);
			}

			String autor = autor();
			OffsetDateTime agora = OffsetDateTime.now(relogio);
			for (PontoGravado x : saem) {
				jdbc.sql("update movia.ponto_embarque set removido_em = ?, removido_por = ? where id = ?")
					.param(agora)
					.param(autor)
					.param(x.id())
					.update();
			}
			// A ordem é única entre os pontos da linha: afasta as atuais antes de gravar as novas.
			jdbc.sql("update movia.ponto_embarque set ordem = ordem + 1000 where linha_id = ? and removido_em is null")
				.param(id)
				.update();
			UUID empresa = EmpresaContexto.atual().orElseThrow();
			for (int i = 0; i < depois.size(); i++) {
				PontoGravado x = depois.get(i);
				if (x.id() == null) {
					jdbc.sql("""
							insert into movia.ponto_embarque (id, empresa_id, linha_id, ordem, nome, minutos_antes_chegada,
							    latitude, longitude)
							values (?, ?, ?, ?, ?, ?, ?, ?)""")
						.param(UUID.randomUUID())
						.param(empresa)
						.param(id)
						.param(i + 1)
						.param(x.nome())
						.param(x.minutos())
						.param(x.latitude())
						.param(x.longitude())
						.update();
				}
				else {
					jdbc.sql("""
							update movia.ponto_embarque set ordem = ?, nome = ?, minutos_antes_chegada = ?, latitude = ?,
							       longitude = ?
							 where id = ?""")
						.param(i + 1)
						.param(x.nome())
						.param(x.minutos())
						.param(x.latitude())
						.param(x.longitude())
						.param(x.id())
						.update();
				}
			}
			subirVersao(id);
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, mudancas, Map.of("acao", "pontos"));
			return new Gravada(id, true, a.versao() + 1, null);
		});
	}

	/** RN-4 e RN-5, ponto a ponto e na lista; a frase diz o número do ponto na ordem nova. */
	private static List<PontoGravado> validarPontos(List<PontoEditado> novos, List<PontoGravado> antes,
			Integer duracao) {
		if (novos.size() < 2) {
			throw new RecusaNaLinha(422, "pontos", "A linha precisa de pelo menos 2 pontos: o primeiro embarque e o destino.");
		}
		Set<UUID> daLinha = antes.stream().map(PontoGravado::id).collect(Collectors.toSet());
		Set<UUID> vistos = new HashSet<>();
		Set<String> nomes = new HashSet<>();
		List<PontoGravado> lista = new ArrayList<>();
		for (int i = 0; i < novos.size(); i++) {
			PontoEditado x = novos.get(i);
			int n = i + 1;
			String campo = "pontos[" + i + "]";
			if (x == null) {
				throw new RecusaNaLinha(422, campo + ".nome", "Informe o nome do ponto " + n + ".");
			}
			if (x.id() != null && (!daLinha.contains(x.id()) || !vistos.add(x.id()))) {
				throw new RecusaNaLinha(422, campo, "Ponto não encontrado nesta linha. Recarregue a ficha.");
			}
			String nome = x.nome() == null ? "" : x.nome().strip();
			if (nome.isEmpty()) {
				throw new RecusaNaLinha(422, campo + ".nome", "Informe o nome do ponto " + n + ".");
			}
			if (nome.length() > 120) {
				throw new RecusaNaLinha(422, campo + ".nome", "O nome do ponto tem no máximo 120 caracteres.");
			}
			if (!nomes.add(nome.toLowerCase(PT_BR))) {
				throw new RecusaNaLinha(422, campo + ".nome", "Já existe o ponto " + nome + " nesta linha.");
			}
			Integer minutos = x.minutosAntesDaChegada();
			boolean destino = i == novos.size() - 1;
			if (destino) {
				minutos = minutos == null ? 0 : minutos;
				if (minutos != 0) {
					throw new RecusaNaLinha(422, campo + ".minutosAntesDaChegada",
							"O último ponto é o destino: a chegada tem 0 minutos.");
				}
			}
			if (minutos == null || minutos < 0 || minutos > 600) {
				throw new RecusaNaLinha(422, campo + ".minutosAntesDaChegada",
						"Informe os minutos antes da chegada do ponto " + n + ", de 0 a 600.");
			}
			if (duracao != null && minutos > duracao) {
				throw new RecusaNaLinha(422, campo + ".minutosAntesDaChegada", "O ponto " + n + " tem " + minutos
						+ " min, mais que a duração da linha (" + duracao + " min).");
			}
			if (i > 0 && minutos > lista.get(i - 1).minutos()) {
				throw new RecusaNaLinha(422, campo + ".minutosAntesDaChegada",
						"O ponto " + n + " não pode ter mais minutos que o ponto " + i + ".");
			}
			if ((x.latitude() == null) != (x.longitude() == null)) {
				throw new RecusaNaLinha(422, campo + (x.latitude() == null ? ".latitude" : ".longitude"),
						"Preencha a latitude e a longitude do ponto " + n + ", ou deixe as duas vazias.");
			}
			if (x.latitude() != null && x.latitude().abs().compareTo(BigDecimal.valueOf(90)) > 0) {
				throw new RecusaNaLinha(422, campo + ".latitude", "A latitude vai de -90 a 90.");
			}
			if (x.longitude() != null && x.longitude().abs().compareTo(BigDecimal.valueOf(180)) > 0) {
				throw new RecusaNaLinha(422, campo + ".longitude", "A longitude vai de -180 a 180.");
			}
			lista.add(new PontoGravado(x.id(), n, nome, minutos, escala6(x.latitude()), escala6(x.longitude())));
		}
		return lista;
	}

	private static BigDecimal escala6(BigDecimal valor) {
		return valor == null ? null : valor.setScale(6, java.math.RoundingMode.HALF_UP);
	}

	private static String coordenadas(PontoGravado p) {
		if (p.latitude() == null) {
			return null;
		}
		return decimal(p.latitude()) + "; " + decimal(p.longitude());
	}

	private static String decimal(BigDecimal valor) {
		return valor.stripTrailingZeros().toPlainString().replace('.', ',');
	}

	// --- turnos, escala padrão e horários (RN-8 a RN-11) ---

	private record Escala(UUID veiculoId, String veiculo, UUID motoristaId, String motorista) {
	}

	private record HorarioGravado(String sentido, LocalTime saida, int dias) {
	}

	Gravada salvarTurno(UUID id, UUID turnoId, TurnoEditado t) {
		exigirPerfil();
		if (t == null) {
			throw new RecusaNaLinha(422, "horarios", "Informe os horários do turno.");
		}
		return transacao.execute(s -> {
			Atual a = travar(id);
			conferir(a, t.versao(), false);
			String turno = turnoDoContrato(a, turnoId);
			Optional<Escala> atual = escala(id, turnoId);
			Escala nova = new Escala(t.veiculoId(), rotuloDoVeiculo(t.veiculoId(), atual), t.motoristaId(),
					rotuloDoMotorista(t.motoristaId(), atual));
			Map<String, HorarioGravado> horarios = validarHorarios(t.horarios());
			Map<String, HorarioGravado> antes = horarios(id, turnoId);

			List<Alteracao> mudancas = new ArrayList<>();
			String onibus = "Turno " + turno + ", ônibus padrão";
			String motorista = "Turno " + turno + ", motorista padrão";
			if (atual.isEmpty()) {
				mudancas.add(preenchido("Turno incluído", turno));
				mudancas.add(preenchido(onibus, aDefinir(nova.veiculo())));
				mudancas.add(preenchido(motorista, aDefinir(nova.motorista())));
			}
			else {
				// Pelo id (dois motoristas podem ter o mesmo nome); no histórico, pelo rótulo (ADR-030).
				Escala e = atual.get();
				if (!Objects.equals(e.veiculoId(), nova.veiculoId())) {
					mudancas.add(new Alteracao(onibus, aDefinir(e.veiculo()), aDefinir(nova.veiculo()), false));
				}
				if (!Objects.equals(e.motoristaId(), nova.motoristaId())) {
					mudancas.add(new Alteracao(motorista, aDefinir(e.motorista()), aDefinir(nova.motorista()), false));
				}
			}
			for (String sentido : List.of("ida", "volta")) {
				HorarioGravado velho = antes.get(sentido);
				HorarioGravado novo = horarios.get(sentido);
				String rotulo = "Turno " + turno + ", " + sentido;
				if (velho == null && novo != null) {
					mudancas.add(preenchido(rotulo, textoDoHorario(novo)));
				}
				else if (velho != null && novo == null) {
					mudancas.add(new Alteracao(rotulo, textoDoHorario(velho), null, false));
				}
				else if (velho != null) {
					mudou(mudancas, rotulo + " — saída", hhmm(velho.saida()), hhmm(novo.saida()));
					mudou(mudancas, rotulo + " — dias", Dias.texto(velho.dias()), Dias.texto(novo.dias()));
				}
			}
			if (mudancas.isEmpty()) {
				return new Gravada(id, false, a.versao(), null);
			}

			UUID empresa = EmpresaContexto.atual().orElseThrow();
			if (atual.isEmpty()) {
				jdbc.sql("""
						insert into movia.escala_padrao (id, empresa_id, linha_id, turno_id, veiculo_id, motorista_id)
						values (?, ?, ?, ?, ?, ?)""")
					.param(UUID.randomUUID())
					.param(empresa)
					.param(id)
					.param(turnoId)
					.param(nova.veiculoId())
					.param(nova.motoristaId())
					.update();
			}
			else {
				jdbc.sql("update movia.escala_padrao set veiculo_id = ?, motorista_id = ? where linha_id = ? and turno_id = ?")
					.param(nova.veiculoId())
					.param(nova.motoristaId())
					.param(id)
					.param(turnoId)
					.update();
			}
			for (String sentido : List.of("ida", "volta")) {
				HorarioGravado novo = horarios.get(sentido);
				HorarioGravado velho = antes.get(sentido);
				if (novo == null && velho != null) {
					jdbc.sql("delete from movia.linha_horario where linha_id = ? and turno_id = ? and sentido = ?")
						.param(id)
						.param(turnoId)
						.param(sentido)
						.update();
				}
				else if (novo != null && velho == null) {
					jdbc.sql("""
							insert into movia.linha_horario (id, empresa_id, linha_id, turno_id, sentido, saida, dias)
							values (?, ?, ?, ?, ?, ?, ?)""")
						.param(UUID.randomUUID())
						.param(empresa)
						.param(id)
						.param(turnoId)
						.param(sentido)
						.param(novo.saida())
						.param(novo.dias())
						.update();
				}
				else if (novo != null && !novo.equals(velho)) {
					jdbc.sql("update movia.linha_horario set saida = ?, dias = ? where linha_id = ? and turno_id = ? and sentido = ?")
						.param(novo.saida())
						.param(novo.dias())
						.param(id)
						.param(turnoId)
						.param(sentido)
						.update();
				}
			}
			subirVersao(id);
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, mudancas, Map.of("acao", "turno", "turno", turno));
			return new Gravada(id, true, a.versao() + 1, avisoDasMarcadas(id));
		});
	}

	Gravada removerTurno(UUID id, UUID turnoId, Integer versao) {
		exigirPerfil();
		return transacao.execute(s -> {
			Atual a = travar(id);
			conferir(a, versao, false);
			String turno = turnoDoContrato(a, turnoId);
			if (escala(id, turnoId).isEmpty()) {
				throw new RecusaNaLinha(422, "turno", "Este turno não está na linha.");
			}
			long n = passageiros.daLinha(id).stream().filter(x -> turno.equals(x.turno())).count();
			if (n > 0) {
				throw new RecusaNaLinha(422, "turno", "O turno " + turno + " desta linha tem " + n
						+ (n == 1 ? " passageiro" : " passageiros")
						+ ". Ele só sai da linha quando não houver passageiros nele.");
			}
			Map<String, HorarioGravado> antes = horarios(id, turnoId);
			List<String> partes = new ArrayList<>();
			for (String sentido : List.of("ida", "volta")) {
				if (antes.containsKey(sentido)) {
					partes.add(sentido + " " + textoDoHorario(antes.get(sentido)));
				}
			}
			jdbc.sql("delete from movia.linha_horario where linha_id = ? and turno_id = ?").param(id).param(turnoId).update();
			jdbc.sql("delete from movia.escala_padrao where linha_id = ? and turno_id = ?").param(id).param(turnoId).update();
			subirVersao(id);
			String antesDoTurno = partes.isEmpty() ? turno + " (sem horários)" : turno + " (" + String.join("; ", partes) + ")";
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
					List.of(new Alteracao("Turno removido", antesDoTurno, null, false)),
					Map.of("acao", "turno_removido", "turno", turno));
			return new Gravada(id, true, a.versao() + 1, avisoDasMarcadas(id));
		});
	}

	private String turnoDoContrato(Atual a, UUID turnoId) {
		if (turnoId == null) {
			throw new RecusaNaLinha(422, "turno", "Escolha um turno do contrato.");
		}
		return jdbc.sql("select codigo from movia.contrato_turno where id = ? and contrato_id = ?")
			.param(turnoId)
			.param(a.contratoId())
			.query(String.class)
			.optional()
			.orElseThrow(() -> new RecusaNaLinha(422, "turno", "Escolha um turno do contrato."));
	}

	private Optional<Escala> escala(UUID linha, UUID turno) {
		return jdbc.sql("""
				select e.veiculo_id, v.prefixo, e.motorista_id, m.nome from movia.escala_padrao e
				  left join movia.veiculo v on v.id = e.veiculo_id
				  left join movia.motorista m on m.id = e.motorista_id
				 where e.linha_id = ? and e.turno_id = ?""")
			.param(linha)
			.param(turno)
			.query((rs, i) -> new Escala(rs.getObject("veiculo_id", UUID.class), rs.getString("prefixo"),
					rs.getObject("motorista_id", UUID.class), rs.getString("nome")))
			.optional();
	}

	private Map<String, HorarioGravado> horarios(UUID linha, UUID turno) {
		Map<String, HorarioGravado> mapa = new HashMap<>();
		jdbc.sql("select sentido, saida, dias from movia.linha_horario where linha_id = ? and turno_id = ?")
			.param(linha)
			.param(turno)
			.query(rs -> {
				mapa.put(rs.getString("sentido"), new HorarioGravado(rs.getString("sentido"),
						rs.getObject("saida", LocalTime.class), rs.getInt("dias")));
			});
		return mapa;
	}

	/** RN-9: só ônibus ativo da empresa; o que já estava no turno pode ficar mesmo se mudou de situação. */
	private String rotuloDoVeiculo(UUID veiculo, Optional<Escala> atual) {
		if (veiculo == null) {
			return null;
		}
		if (atual.isPresent() && veiculo.equals(atual.get().veiculoId())) {
			return atual.get().veiculo();
		}
		return jdbc.sql("select prefixo from movia.veiculo where id = ? and ativo")
			.param(veiculo)
			.query(String.class)
			.optional()
			.orElseThrow(() -> new RecusaNaLinha(422, "veiculo", "Escolha um ônibus ativo."));
	}

	private String rotuloDoMotorista(UUID motorista, Optional<Escala> atual) {
		if (motorista == null) {
			return null;
		}
		if (atual.isPresent() && motorista.equals(atual.get().motoristaId())) {
			return atual.get().motorista();
		}
		if (jdbc.sql("select count(*) from movia.motorista where id = ? and not movia.dirige(cargo_id)")
			.param(motorista)
			.query(Integer.class)
			.single() > 0) {
			// Operador sem o cargo Motorista (051b, RN-8).
			throw new RecusaNaLinha(422, "motorista", "Escolha um motorista.");
		}
		return jdbc.sql("select nome from movia.motorista where id = ? and ativo")
			.param(motorista)
			.query(String.class)
			.optional()
			.orElseThrow(() -> new RecusaNaLinha(422, "motorista", "Escolha um motorista ativo."));
	}

	/** RN-10: no máximo uma ida e uma volta, cada uma com a saída em HH:mm e pelo menos um dia. */
	private static Map<String, HorarioGravado> validarHorarios(List<HorarioEditado> lista) {
		Map<String, HorarioGravado> mapa = new HashMap<>();
		if (lista == null) {
			return mapa;
		}
		for (HorarioEditado h : lista) {
			if (h == null || !"ida".equals(h.sentido()) && !"volta".equals(h.sentido())) {
				throw new RecusaNaLinha(422, "horarios", "Escolha ida ou volta.");
			}
			String campo = h.sentido();
			if (mapa.containsKey(h.sentido())) {
				throw new RecusaNaLinha(422, campo, "Este turno já tem um horário de " + h.sentido() + ".");
			}
			LocalTime saida = hora(h.saida());
			if (saida == null) {
				throw new RecusaNaLinha(422, campo + ".saida", "Informe a saída em HH:mm.");
			}
			Set<Integer> dias = h.dias() == null ? Set.of() : new LinkedHashSet<>(h.dias());
			if (dias.isEmpty()) {
				throw new RecusaNaLinha(422, campo + ".dias", "Marque pelo menos um dia.");
			}
			if (dias.stream().anyMatch(d -> d == null || d < 1 || d > 7)) {
				throw new RecusaNaLinha(422, campo + ".dias", "Os dias vão de segunda (1) a domingo (7).");
			}
			mapa.put(h.sentido(), new HorarioGravado(h.sentido(), saida, Dias.numero(dias)));
		}
		return mapa;
	}

	private static String textoDoHorario(HorarioGravado h) {
		return hhmm(h.saida()) + ", " + Dias.texto(h.dias());
	}

	// --- desativar e reativar (RN-14 a RN-16) ---

	/** As Programadas da linha depois do dia (a confirmação de "Desativar linha", RN-14). */
	int marcadasDepois(UUID id, LocalDate dia) {
		exigirPerfil();
		return transacao.execute(s -> {
			travarSemBloquear(id);
			return contarMarcadas(id, (dia == null ? hoje() : dia).plusDays(1)).total();
		});
	}

	Gravada desativar(UUID id, Desativacao d) {
		exigirPerfil();
		String motivo = d == null || d.motivo() == null ? "" : d.motivo().strip();
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			Atual a = travar(id);
			conferir(a, d == null ? null : d.versao(), false);
			if (motivo.length() < 3) {
				throw new RecusaNaLinha(422, "motivo", "Informe o motivo.");
			}
			if (motivo.length() > 300) {
				throw new RecusaNaLinha(422, "motivo", "O motivo tem no máximo 300 caracteres.");
			}
			LocalDate ultima = d.ultimaViagemEm() == null ? hoje : d.ultimaViagemEm();
			if (ultima.isBefore(hoje)) {
				throw new RecusaNaLinha(422, "ultimaViagemEm", "A última viagem não pode ser antes de hoje.");
			}
			jdbc.sql("""
					update movia.linha set ativa = false, desativada_em = ?, desativada_por = ?, motivo_desativacao = ?,
					       ultima_viagem_em = ?, versao = versao + 1
					 where id = ?""")
				.param(OffsetDateTime.now(relogio))
				.param(autor())
				.param(motivo)
				.param(ultima)
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.DESATIVACAO,
					List.of(new Alteracao("Situação", "Ativa", "Desativada", false),
							preenchido("Última viagem em", DATA.format(ultima))),
					Map.of(), motivo);
			return new Gravada(id, true, a.versao() + 1, avisoDasMarcadas(id));
		});
	}

	Gravada reativar(UUID id, Integer versao) {
		exigirPerfil();
		return transacao.execute(s -> {
			Atual a = travar(id);
			conferir(a, versao, true);
			if (a.ativa()) {
				return new Gravada(id, false, a.versao(), null);
			}
			jdbc.sql("""
					update movia.linha set ativa = true, desativada_em = null, desativada_por = null,
					       motivo_desativacao = null, ultima_viagem_em = null, versao = versao + 1
					 where id = ?""")
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.REATIVACAO,
					List.of(new Alteracao("Situação", "Desativada", "Ativa", false)), Map.of());
			return new Gravada(id, true, a.versao() + 1, null);
		});
	}

	// --- histórico (RN-18) ---

	HistoricoDeRegistros.Pagina historico(UUID id, int pagina, int tamanho) {
		return transacao.execute(s -> {
			travarSemBloquear(id);
			return historicos.consultarAlteracoes(ENTIDADE, id, pagina, tamanho);
		});
	}

	// --- apoio ---

	private record Atual(UUID id, UUID contratoId, String contrato, LocalDate vigenciaInicio, LocalDate vigenciaFim,
			String codigo, String nome, BigDecimal km, Integer duracao, LocalDate valeDe, LocalDate valeAte,
			boolean ativa, int versao) {
	}

	/** A linha travada até o fim da transação; de outra empresa ou inexistente, 404 (RN-22). */
	private Atual travar(UUID id) {
		return jdbc.sql("""
				select l.id, l.contrato_id, c.numero, c.vigencia_inicio, c.vigencia_fim, l.codigo, l.nome, l.km_por_viagem,
				       l.duracao_min, l.vale_de, l.vale_ate, l.ativa, l.versao
				  from movia.linha l join movia.contrato c on c.id = l.contrato_id
				 where l.id = ? for update of l""")
			.param(id)
			.query((rs, i) -> new Atual(rs.getObject("id", UUID.class), rs.getObject("contrato_id", UUID.class),
					rs.getString("numero"), rs.getObject("vigencia_inicio", LocalDate.class),
					rs.getObject("vigencia_fim", LocalDate.class), rs.getString("codigo"), rs.getString("nome"),
					rs.getBigDecimal("km_por_viagem"), (Integer) rs.getObject("duracao_min", Integer.class),
					rs.getObject("vale_de", LocalDate.class), rs.getObject("vale_ate", LocalDate.class),
					rs.getBoolean("ativa"), rs.getInt("versao")))
			.optional()
			.orElseThrow(() -> new RecusaNaLinha(404, "Linha não encontrada."));
	}

	private void travarSemBloquear(UUID id) {
		boolean existe = jdbc.sql("select count(*) from movia.linha where id = ?").param(id).query(Integer.class).single() > 0;
		if (!existe) {
			throw new RecusaNaLinha(404, "Linha não encontrada.");
		}
	}

	/** RN-15 (desativada não se edita) e RN-21 (a versão que a tela abriu). */
	private static void conferir(Atual a, Integer versao, boolean reativando) {
		if (!reativando && !a.ativa()) {
			throw new RecusaNaLinha(409, DESATIVADA);
		}
		if (versao == null || versao != a.versao()) {
			throw new RecusaNaLinha(409, ALTERADA_POR_OUTRA_PESSOA);
		}
	}

	private void subirVersao(UUID id) {
		jdbc.sql("update movia.linha set versao = versao + 1 where id = ?").param(id).update();
	}

	private ViagensMarcadasDasLinhas.Marcadas contarMarcadas(UUID linha, LocalDate aPartirDe) {
		ViagensMarcadasDasLinhas fonte = marcadas.getIfAvailable();
		return fonte == null ? new ViagensMarcadasDasLinhas.Marcadas(0, null) : fonte.daLinha(linha, aPartirDe);
	}

	/** RN-13: "As 8 viagens já marcadas desta linha (até 13/10/2026) não mudam. ..."; nulo sem marcadas. */
	private String avisoDasMarcadas(UUID linha) {
		ViagensMarcadasDasLinhas.Marcadas m = contarMarcadas(linha, hoje());
		if (m.total() == 0) {
			return null;
		}
		String para = " Para mudá-las, use a Escala do dia ou Viagens.";
		if (m.total() == 1) {
			return "A viagem já marcada desta linha (em " + DATA.format(m.ate())
					+ ") não muda. Para mudá-la, use a Escala do dia ou Viagens.";
		}
		return "As " + m.total() + " viagens já marcadas desta linha (até " + DATA.format(m.ate()) + ") não mudam." + para;
	}

	private LocalDate hoje() {
		return LocalDate.now(relogio.withZone(FUSO));
	}

	private static String autor() {
		return UsuarioLogado.atual().map(UsuarioLogado::nome).orElse("Sistema");
	}

	/** RN-19: o administrativo só vê; manutenção, motorista e cliente nem veem. */
	private static void exigirPerfil() {
		Perfil perfil = UsuarioLogado.atual().map(UsuarioLogado::perfil).orElse(null);
		if (perfil == null || !ALTERAM.contains(perfil)) {
			throw new RecusaNaLinha(403, "Seu perfil não cria nem altera linhas.");
		}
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
		return String.format("%02d:%02d", t.getHour(), t.getMinute());
	}

	/** "62", "38,5" (RN-20). */
	static String km(BigDecimal km) {
		if (km == null) {
			return null;
		}
		NumberFormat f = NumberFormat.getNumberInstance(PT_BR);
		f.setMaximumFractionDigits(1);
		return f.format(km);
	}

	private static String valeAte(LocalDate d) {
		return d == null ? "até o fim do contrato" : DATA.format(d);
	}

	private static String aDefinir(String rotulo) {
		return rotulo == null ? "a definir" : rotulo;
	}

	private static Alteracao preenchido(String campo, String valor) {
		return new Alteracao(campo, null, valor, false);
	}

	private static void mudou(List<Alteracao> mudancas, String campo, String antes, String depois) {
		if (!Objects.equals(antes, depois)) {
			mudancas.add(new Alteracao(campo, antes, depois, false));
		}
	}

}
