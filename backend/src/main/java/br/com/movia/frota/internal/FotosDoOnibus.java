package br.com.movia.frota.internal;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;

/**
 * As fotos do ônibus (demanda 054): até três, uma por posição da galeria da ficha (frente, lateral e interior). O
 * arquivo vai para o object storage dos documentos pela API ({@link ArquivosDaEmpresa}, ADR-024) e o registro fica
 * em {@code movia.veiculo_foto}, imutável: trocar ou excluir só tira a foto da galeria (RN-5), com quem e quando no
 * histórico do ônibus (RN-9). O isolamento entre empresas vem do banco (RLS).
 */
@Component
class FotosDoOnibus {

	/** As posições da galeria, na ordem da ficha (RN-1). */
	static final List<String> POSICOES = List.of("frente", "lateral", "interior");

	static final int LIMITE = 10 * 1024 * 1024;
	static final String NAO_E_FOTO = "Envie uma foto (JPG ou PNG).";
	static final String GRANDE_DEMAIS = "O arquivo passa de 10 MB. Envie um arquivo menor.";
	static final String STORAGE_FORA_DO_AR = "Não foi possível enviar as fotos agora. Tente de novo em alguns minutos.";

	private static final Map<String, String> NO_HISTORICO = Map.of("frente", "da frente", "lateral", "da lateral",
			"interior", "do interior");
	private static final int[] PNG = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
	private static final int[] JPG = { 0xFF, 0xD8, 0xFF };

	/** A foto atual de uma posição, para a galeria e o modal (RN-6). */
	record Foto(UUID id, String enviadaPor, Instant enviadaEm) {
	}

	/** As fotos atuais do ônibus; nula a posição sem foto. */
	record Fotos(Foto frente, Foto lateral, Foto interior) {

		static final Fotos NENHUMA = new Fotos(null, null, null);

	}

	/** Uma foto enviada no painel Editar, ainda não conferida. */
	record FotoEnviada(String posicao, byte[] conteudo) {
	}

	/** O que o painel pede (RN-4): as fotos enviadas (novas ou trocadas) e as posições a excluir. */
	record Pedido(List<FotoEnviada> enviadas, Set<String> excluidas) {

		static final Pedido NADA = new Pedido(List.of(), Set.of());

		boolean vazio() {
			return enviadas.isEmpty() && excluidas.isEmpty();
		}

	}

	/** Uma foto conferida: o tipo pelo conteúdo. */
	record FotoConferida(String posicao, String tipo, byte[] conteudo) {
	}

	/** O arquivo da foto, para a API servir. */
	record Arquivo(byte[] conteudo, String tipo) {
	}

	/** O storage não respondeu: 503, e nada é gravado (RN-4). */
	static class Indisponivel extends RuntimeException {

		Indisponivel(Throwable causa) {
			super(STORAGE_FORA_DO_AR, causa);
		}

	}

	private final JdbcClient jdbc;
	private final ArquivosDaEmpresa arquivos;
	private final RegistroDeHistorico historico;
	private final TransactionTemplate transacao;
	private final Clock relogio;

	FotosDoOnibus(JdbcClient jdbc, ArquivosDaEmpresa arquivos, RegistroDeHistorico historico,
			TransactionTemplate transacao, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.arquivos = arquivos;
		this.historico = historico;
		this.transacao = transacao;
		this.relogio = relogio.orElse(Clock.systemUTC());
	}

	/** As fotos atuais, numa transação própria (a ficha). */
	Fotos lerAtuais(UUID veiculo) {
		return transacao.execute(s -> atuais(veiculo));
	}

	/** As fotos atuais, na transação de quem chama. */
	Fotos atuais(UUID veiculo) {
		Map<String, Foto> porPosicao = new LinkedHashMap<>();
		jdbc.sql("""
				select id, posicao, enviada_por_nome, enviada_em from movia.veiculo_foto
				where veiculo_id = ? and retirada_em is null""")
			.param(veiculo)
			.query((rs, n) -> Map.entry(rs.getString("posicao"), new Foto(rs.getObject("id", UUID.class),
					rs.getString("enviada_por_nome"), rs.getTimestamp("enviada_em").toInstant())))
			.list()
			.forEach(e -> porPosicao.put(e.getKey(), e.getValue()));
		return new Fotos(porPosicao.get("frente"), porPosicao.get("lateral"), porPosicao.get("interior"));
	}

	/**
	 * Confere as fotos enviadas pelo conteúdo, e não pela extensão (RN-3): JPG ou PNG, até 10 MB. Os erros vão para
	 * {@code erros}, no campo {@code fotos.<posição>}.
	 */
	static List<FotoConferida> conferir(Pedido pedido, Map<String, String> erros) {
		List<FotoConferida> conferidas = new ArrayList<>();
		for (FotoEnviada f : pedido.enviadas()) {
			String campo = "fotos." + f.posicao();
			if (!POSICOES.contains(f.posicao())) {
				continue;
			}
			byte[] c = f.conteudo();
			if (c != null && c.length > LIMITE) {
				erros.put(campo, GRANDE_DEMAIS);
				continue;
			}
			String tipo = tipo(c);
			if (tipo == null) {
				erros.put(campo, NAO_E_FOTO);
				continue;
			}
			conferidas.add(new FotoConferida(f.posicao(), tipo, c));
		}
		return conferidas;
	}

	/**
	 * Aplica o pedido já conferido, na transação de quem chama (o cadastro do ônibus, tudo ou nada): exclui, envia e
	 * troca, com uma entrada no histórico por foto. Devolve quantas linhas entraram no histórico.
	 * @throws Indisponivel com o storage fora do ar; quem chama desfaz a transação
	 */
	int aplicar(UUID veiculo, List<FotoConferida> enviadas, Set<String> excluidas) {
		UUID empresa = EmpresaContexto.atual().orElseThrow();
		Instant agora = Instant.now(relogio);
		Fotos atuais = atuais(veiculo);
		int linhas = 0;
		for (String posicao : POSICOES) {
			FotoConferida nova = enviadas.stream().filter(f -> f.posicao().equals(posicao)).findFirst().orElse(null);
			boolean temAtual = atual(atuais, posicao) != null;
			if (nova == null && !(excluidas.contains(posicao) && temAtual)) {
				continue;
			}
			if (temAtual) {
				jdbc.sql("update movia.veiculo_foto set retirada_em = ? where veiculo_id = ? and posicao = ? "
						+ "and retirada_em is null")
					.param(Timestamp.from(agora))
					.param(veiculo)
					.param(posicao)
					.update();
			}
			String acao;
			if (nova != null) {
				String chave;
				try {
					chave = arquivos.guardar("fotos", nova.tipo(), nova.conteudo());
				}
				catch (ArquivosDaEmpresa.Indisponivel erro) {
					throw new Indisponivel(erro);
				}
				UsuarioLogado quem = UsuarioLogado.atual().orElse(null);
				jdbc.sql("""
						insert into movia.veiculo_foto (id, empresa_id, veiculo_id, posicao, chave, tipo, tamanho,
						  enviada_por, enviada_por_nome, enviada_em)
						values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""")
					.param(UUID.randomUUID())
					.param(empresa)
					.param(veiculo)
					.param(posicao)
					.param(chave)
					.param(nova.tipo())
					.param(nova.conteudo().length)
					.param(quem == null ? null : quem.usuarioId())
					.param(quem == null ? "Sistema" : quem.nome())
					.param(Timestamp.from(agora))
					.update();
				acao = temAtual ? "trocada" : "enviada";
			}
			else {
				acao = "excluida";
			}
			historico.registrar(ServicoDeOnibus.ENTIDADE, veiculo, Operacao.ALTERACAO,
					List.of(new Alteracao("foto." + posicao, null, null, false)),
					Map.of("foto", posicao, "acao", acao, "texto",
							"Foto " + NO_HISTORICO.get(posicao) + " " + (acao.equals("excluida") ? "excluída" : acao)));
			linhas++;
		}
		return linhas;
	}

	/** O arquivo da foto do ônibus, só da empresa do contexto (RN-8): de outra empresa, vazio (404). */
	Optional<Arquivo> abrir(UUID veiculo, UUID foto) {
		return transacao.execute(s -> jdbc.sql("""
				select chave, tipo from movia.veiculo_foto where id = ? and veiculo_id = ?""")
			.param(foto)
			.param(veiculo)
			.query((rs, n) -> new String[] { rs.getString("chave"), rs.getString("tipo") })
			.optional()
			.map(r -> {
				try {
					return new Arquivo(arquivos.ler(r[0]), r[1]);
				}
				catch (ArquivosDaEmpresa.Indisponivel erro) {
					throw new Indisponivel(erro);
				}
			}));
	}

	private static Foto atual(Fotos fotos, String posicao) {
		return switch (posicao) {
			case "frente" -> fotos.frente();
			case "lateral" -> fotos.lateral();
			default -> fotos.interior();
		};
	}

	/** @return {@code image/png} ou {@code image/jpeg}; nulo se não é foto */
	static String tipo(byte[] conteudo) {
		if (conteudo == null || conteudo.length == 0) {
			return null;
		}
		if (comeca(conteudo, PNG)) {
			return "image/png";
		}
		if (comeca(conteudo, JPG)) {
			return "image/jpeg";
		}
		return null;
	}

	private static boolean comeca(byte[] c, int[] assinatura) {
		if (c.length < assinatura.length) {
			return false;
		}
		for (int i = 0; i < assinatura.length; i++) {
			if ((c[i] & 0xFF) != assinatura[i]) {
				return false;
			}
		}
		return true;
	}

}
