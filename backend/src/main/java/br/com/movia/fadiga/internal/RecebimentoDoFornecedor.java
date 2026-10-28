package br.com.movia.fadiga.internal;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Os eventos e os vídeos mandados pelo fornecedor de câmera e telemetria (demanda 045, RN-10 a RN-12), na empresa
 * da chave (já ligada ao contexto pelo filtro). Motorista e viagem vêm da viagem do ônibus no horário (RN-2).
 */
@Service
class RecebimentoDoFornecedor {

	static final Set<String> TIPOS = Set.of("cochilo", "celular", "bocejo", "freada");
	static final Set<String> GRAVIDADES = Set.of("grave", "media", "leve");
	static final Set<String> CAMERAS = Set.of("cabine", "frontal");
	static final Set<String> TIPOS_DE_VIDEO = Set.of("video/mp4", "video/webm");
	static final int VIDEO_MAXIMO = 50 * 1024 * 1024;

	/** Um ponto da série: segundos desde {@code inicioDoTrecho}, km/h e posição (opcional). */
	record PontoRecebido(Double t, Double v, Double lat, Double lon) {
	}

	record EventoRecebido(String referencia, String tipo, String gravidade, OffsetDateTime ocorridoEm, String prefixo,
			String local, BigDecimal latitude, BigDecimal longitude, Integer velocidadeKmh, Integer duracaoMs,
			Integer velocidadeFinalKmh, BigDecimal desaceleracaoG, OffsetDateTime inicioDoTrecho,
			List<PontoRecebido> serie) {
	}

	/** @param criado {@code false} quando a referência já existia (nada mudou) */
	record Recebido(UUID id, boolean criado, UUID viagemId, UUID motoristaId) {
	}

	private final JdbcClient jdbc;
	private final ArquivosDaEmpresa arquivos;
	private final TransactionTemplate transacao;

	RecebimentoDoFornecedor(JdbcClient jdbc, ArquivosDaEmpresa arquivos, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.arquivos = arquivos;
		this.transacao = transacao;
	}

	Recebido receber(EventoRecebido e) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (e.referencia() == null || e.referencia().isBlank() || e.referencia().length() > 100) {
			erros.put("referencia", "Informe a referência do evento, com até 100 caracteres.");
		}
		if (e.tipo() == null || !TIPOS.contains(e.tipo())) {
			erros.put("tipo", "Use cochilo, celular, bocejo ou freada.");
		}
		if (e.gravidade() != null && !GRAVIDADES.contains(e.gravidade())) {
			erros.put("gravidade", "Use grave, media ou leve.");
		}
		if (e.ocorridoEm() == null) {
			erros.put("ocorridoEm", "Informe quando o evento aconteceu.");
		}
		if (e.prefixo() == null || e.prefixo().isBlank()) {
			erros.put("prefixo", "Informe o prefixo do ônibus.");
		}
		if (e.serie() != null && e.serie().stream().anyMatch(p -> p == null || p.t() == null || p.v() == null)) {
			erros.put("serie", "Cada ponto da série precisa de t e v.");
		}
		if (!erros.isEmpty()) {
			throw ProblemaDaFadiga.camposInvalidos(erros);
		}
		return transacao.execute(s -> {
			Optional<UUID> existente = jdbc.sql("select id from movia.fadiga_evento where referencia = ?")
				.param(e.referencia().strip())
				.query(UUID.class)
				.optional();
			if (existente.isPresent()) {
				Map<String, Object> r = jdbc.sql("select viagem_id, motorista_id from movia.fadiga_evento where id = ?")
					.param(existente.get())
					.query()
					.singleRow();
				return new Recebido(existente.get(), false, (UUID) r.get("viagem_id"), (UUID) r.get("motorista_id"));
			}
			UUID veiculo = jdbc.sql("select id from movia.veiculo where prefixo = ?")
				.param(e.prefixo().strip())
				.query(UUID.class)
				.optional()
				.orElseThrow(() -> ProblemaDaFadiga.camposInvalidos(Map.of("prefixo", "Ônibus não encontrado.")));
			// RN-2: a viagem do ônibus no horário, da saída à chegada previstas.
			// 051b (RN-1): o evento só se liga a quem tem o cargo Motorista.
			Map<String, Object> viagem = jdbc.sql("""
					select v.id, case when movia.dirige(m.cargo_id) then v.motorista_id end as motorista_id
					  from movia.viagem v
					  left join movia.motorista m on m.id = v.motorista_id
					 where v.veiculo_id = ? and v.excluida_em is null
					   and v.status in ('programada', 'em_andamento', 'concluida')
					   and v.saida_prevista <= ? and coalesce(v.chegada_prevista, v.saida_prevista) >= ?
					 order by v.saida_prevista desc limit 1""")
				.params(veiculo, e.ocorridoEm(), e.ocorridoEm())
				.query()
				.listOfRows()
				.stream()
				.findFirst()
				.orElse(Map.of());
			UUID id = UUID.randomUUID();
			UUID viagemId = (UUID) viagem.get("id");
			UUID motoristaId = (UUID) viagem.get("motorista_id");
			jdbc.sql("""
					insert into movia.fadiga_evento (id, empresa_id, referencia, tipo, gravidade, ocorrido_em, veiculo_id,
					    motorista_id, viagem_id, local, latitude, longitude, velocidade_kmh, duracao_ms,
					    velocidade_final_kmh, desaceleracao_g, inicio_do_trecho, serie)
					values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb))""")
				.params(id, empresa(), e.referencia().strip(), e.tipo(), gravidade(e), e.ocorridoEm(), veiculo,
						motoristaId, viagemId, e.local(), e.latitude(), e.longitude(), e.velocidadeKmh(), e.duracaoMs(),
						e.velocidadeFinalKmh(), e.desaceleracaoG(), e.inicioDoTrecho(), serie(e.serie()))
				.update();
			return new Recebido(id, true, viagemId, motoristaId);
		});
	}

	/** RN-12: grava o vídeo da câmera; mandar de novo grava outro, e vale o mais recente. */
	UUID receberVideo(String referencia, String camera, String tipo, byte[] conteudo) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (!CAMERAS.contains(camera)) {
			erros.put("camera", "Use cabine ou frontal.");
		}
		String tipoLimpo = tipo == null ? "" : tipo.split(";")[0].strip().toLowerCase();
		if (!TIPOS_DE_VIDEO.contains(tipoLimpo)) {
			erros.put("tipo", "Mande o vídeo em video/mp4 ou video/webm.");
		}
		if (conteudo == null || conteudo.length == 0 || conteudo.length > VIDEO_MAXIMO) {
			erros.put("arquivo", "Mande um vídeo de até 50 MB.");
		}
		if (!erros.isEmpty()) {
			throw ProblemaDaFadiga.camposInvalidos(erros);
		}
		return transacao.execute(s -> {
			UUID evento = jdbc.sql("select id from movia.fadiga_evento where referencia = ?")
				.param(referencia)
				.query(UUID.class)
				.optional()
				.orElseThrow(() -> ProblemaDaFadiga.naoEncontrado("Evento não encontrado."));
			String chave;
			try {
				chave = arquivos.guardar("fadiga", tipoLimpo, conteudo);
			}
			catch (ArquivosDaEmpresa.Indisponivel erro) {
				throw ProblemaDaFadiga.armazenamentoForaDoAr();
			}
			UUID id = UUID.randomUUID();
			jdbc.sql("""
					insert into movia.fadiga_video (id, empresa_id, evento_id, camera, exemplo, chave, tipo, tamanho)
					values (?, ?, ?, ?, false, ?, ?, ?)""")
				.params(id, empresa(), evento, camera, chave, tipoLimpo, conteudo.length)
				.update();
			return id;
		});
	}

	/** RN-1: a gravidade do fornecedor ou a padrão do tipo; na freada, pela desaceleração. */
	static String gravidade(EventoRecebido e) {
		if (e.gravidade() != null) {
			return e.gravidade();
		}
		return switch (e.tipo()) {
			case "cochilo" -> "grave";
			case "celular" -> "media";
			case "bocejo" -> "leve";
			default -> {
				double g = e.desaceleracaoG() == null ? 0 : e.desaceleracaoG().doubleValue();
				yield g >= 0.60 ? "grave" : g >= 0.40 ? "media" : "leve";
			}
		};
	}

	/** A série em JSON, só com os números (sem texto do fornecedor). */
	private static String serie(List<PontoRecebido> serie) {
		if (serie == null) {
			return "[]";
		}
		return serie.stream()
			.map(p -> "{\"t\":" + p.t() + ",\"v\":" + p.v() + (p.lat() == null ? "" : ",\"lat\":" + p.lat())
					+ (p.lon() == null ? "" : ",\"lon\":" + p.lon()) + "}")
			.collect(Collectors.joining(",", "[", "]"));
	}

	private static UUID empresa() {
		return EmpresaContexto.atual().orElseThrow(() -> new IllegalStateException("Integração sem empresa"));
	}

}
