package br.com.movia.contratos.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.MotivoObrigatorioException;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.contratos.ContratosDaEmpresa.Cliente;

/**
 * Cadastrar, editar, desativar e reativar o cliente (demanda 014c, RN-4 a RN-8), cada um numa transação na
 * empresa do contexto (o RLS isola as empresas). Gravado com SQL direto, então o histórico sai pelo
 * {@link RegistroDeHistorico} na mesma transação, só com os campos que mudaram (RN-22). A API valida tudo de
 * novo, com as mesmas mensagens da tela (RN-19).
 */
@Service
class CadastroDeClientes {

	static final String ENTIDADE = "cliente";

	static final String INFORME_O_NOME = "Informe o nome do cliente.";
	static final String NOME_REPETIDO = "Já existe um cliente com este nome.";
	static final String CNPJ_INVALIDO = "CNPJ inválido. Confira os números.";
	static final String CIDADE_UF = "Use o formato Cidade/UF, ex.: Itabirito/MG.";
	static final String TELEFONE_INVALIDO = "Informe o DDD e o número, ex.: (31) 90000-0101.";
	static final String EMAIL_INVALIDO = "Informe um e-mail válido.";
	static final String TELEFONE_OU_EMAIL = "Informe o telefone ou o e-mail do contato.";
	static final String NOME_DO_CONTATO = "Informe o nome do contato.";
	static final String INFORME_O_MOTIVO = "Informe o motivo.";
	static final String DESATIVADO_NAO_EDITA = "Cliente desativado não pode ser editado. Reative antes.";
	static final String JA_ATIVO = "Este cliente já está ativo.";
	/** [HIPÓTESE] desativar duas vezes. */
	static final String JA_DESATIVADO = "Este cliente já está desativado.";
	static final String EDITADO_POR_OUTRA = "Este cliente foi alterado por outra pessoa enquanto você editava. Feche "
			+ "e abra de novo para ver a versão atual.";
	static final String NAO_ENCONTRADO = "Cliente não encontrado.";

	/** O que o painel "Novo cliente" / "Editar cliente" envia (RN-4). */
	record Dados(String nome, String cnpj, String cidade, String contatoNome, String contatoCargo,
			String contatoTelefone, String contatoEmail) {
	}

	/** @param mudancas quantas linhas foram para o histórico (0: nada mudou, nada gravado) */
	record ResultadoDaEdicao(Cliente cliente, int mudancas) {
	}

	/** O cliente como está gravado, travado para editar. */
	private record Atual(UUID id, String nome, String cnpj, String cidade, String contatoNome, String contatoCargo,
			String contatoTelefone, String contatoEmail, boolean ativo, int versao) {

		Dados dados() {
			return new Dados(nome, cnpj, cidade, contatoNome, contatoCargo, contatoTelefone, contatoEmail);
		}

	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final RegistroDeHistorico registro;
	private final ServicoDeContratos leitura;
	private final Clock relogio;

	CadastroDeClientes(JdbcClient jdbc, TransactionTemplate transacao, RegistroDeHistorico registro,
			ServicoDeContratos leitura, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.registro = registro;
		this.leitura = leitura;
		this.relogio = relogio.orElse(Clock.system(ServicoDeContratos.FUSO));
	}

	/** RN-4 e RN-22: grava o cliente ativo e registra a criação com os campos informados. */
	Cliente cadastrar(Dados pedido) {
		UUID novo = semRepetir(() -> transacao.execute(s -> {
			Dados d = validar(pedido, null);
			UUID id = UUID.randomUUID();
			jdbc.sql("""
					insert into movia.cliente (id, empresa_id, nome, cnpj, cidade, contato_nome, contato_cargo,
					    contato_telefone, contato_email)
					values (?, movia.empresa_atual(), ?, ?, ?, ?, ?, ?, ?)""")
				.param(id)
				.param(d.nome())
				.param(d.cnpj())
				.param(d.cidade())
				.param(d.contatoNome())
				.param(d.contatoCargo())
				.param(d.contatoTelefone())
				.param(d.contatoEmail())
				.update();
			registro.registrar(ENTIDADE, id, Operacao.CRIACAO, diferencas(null, d), Map.of("nome", d.nome()));
			return id;
		}));
		return leitura.cliente(novo).orElseThrow();
	}

	/** RN-7 e RN-21: o desativado não se edita; a versão aberta tem de ser a gravada. */
	ResultadoDaEdicao editar(UUID id, Integer versao, Dados pedido) {
		int mudancas = semRepetir(() -> transacao.execute(s -> {
			Atual atual = travar(id);
			if (!atual.ativo()) {
				throw ProblemaDosContratos.conflito(DESATIVADO_NAO_EDITA);
			}
			conferirVersao(atual, versao);
			Dados novo = validar(pedido, atual);
			List<Alteracao> alteracoes = diferencas(atual.dados(), novo);
			if (alteracoes.isEmpty()) {
				return 0;
			}
			jdbc.sql("""
					update movia.cliente
					   set nome = ?, cnpj = ?, cidade = ?, contato_nome = ?, contato_cargo = ?, contato_telefone = ?,
					       contato_email = ?, versao = versao + 1
					 where id = ?""")
				.param(novo.nome())
				.param(novo.cnpj())
				.param(novo.cidade())
				.param(novo.contatoNome())
				.param(novo.contatoCargo())
				.param(novo.contatoTelefone())
				.param(novo.contatoEmail())
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, alteracoes, Map.of("nome", novo.nome()));
			return alteracoes.size();
		}));
		return new ResultadoDaEdicao(leitura.cliente(id).orElseThrow(), mudancas);
	}

	/**
	 * RN-6: só sem contrato Vigente nem A iniciar (o encerramento marcado conta como vigente até a data), com o
	 * motivo obrigatório. Nada do cliente é apagado.
	 */
	Cliente desativar(UUID id, Integer versao, String motivo) {
		transacao.executeWithoutResult(s -> {
			Atual atual = travar(id);
			if (!atual.ativo()) {
				throw ProblemaDosContratos.conflito(JA_DESATIVADO);
			}
			conferirVersao(atual, versao);
			LocalDate hoje = LocalDate.ofInstant(relogio.instant(), ServicoDeContratos.FUSO);
			jdbc.sql("""
					select numero from movia.contrato
					 where cliente_id = ? and coalesce(encerramento_data, vigencia_fim) >= ?
					 order by vigencia_inicio, numero limit 1""")
				.param(id)
				.param(hoje)
				.query(String.class)
				.optional()
				.ifPresent(numero -> {
					throw ProblemaDosContratos.conflito("O cliente tem o contrato " + numero
							+ " vigente ou a iniciar. Encerre o contrato antes de desativar o cliente.");
				});
			String texto = motivo(motivo);
			jdbc.sql("""
					update movia.cliente
					   set ativo = false, desativado_em = ?, desativacao_motivo = ?, versao = versao + 1
					 where id = ?""")
				.param(OffsetDateTime.ofInstant(relogio.instant(), ServicoDeContratos.FUSO))
				.param(texto)
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.DESATIVACAO, List.of(), Map.of("nome", atual.nome()), texto);
		});
		return leitura.cliente(id).orElseThrow();
	}

	/** RN-7: sem motivo e sem modal, como o ônibus (006 RN-28). */
	Cliente reativar(UUID id) {
		transacao.executeWithoutResult(s -> {
			Atual atual = travar(id);
			if (atual.ativo()) {
				throw ProblemaDosContratos.conflito(JA_ATIVO);
			}
			jdbc.sql("""
					update movia.cliente
					   set ativo = true, desativado_em = null, desativacao_motivo = null, versao = versao + 1
					 where id = ?""")
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.REATIVACAO, List.of(), Map.of("nome", atual.nome()));
		});
		return leitura.cliente(id).orElseThrow();
	}

	/** O motivo obrigatório (003, {@code Auditoria.exigirMotivo}), até 200 caracteres, como erro do campo. */
	static String motivo(String motivo) {
		String texto;
		try {
			texto = Auditoria.exigirMotivo(motivo);
		}
		catch (MotivoObrigatorioException e) {
			throw ProblemaDosContratos.campo("motivo", INFORME_O_MOTIVO);
		}
		if (texto.length() > 200) {
			throw ProblemaDosContratos.campo("motivo", "Use até 200 caracteres.");
		}
		return texto;
	}

	private Atual travar(UUID id) {
		return jdbc.sql("""
				select id, nome, cnpj, cidade, contato_nome, contato_cargo, contato_telefone, contato_email, ativo, versao
				  from movia.cliente where id = ? for update""")
			.param(id)
			.query((rs, i) -> new Atual(rs.getObject("id", UUID.class), rs.getString("nome"), rs.getString("cnpj"),
					rs.getString("cidade"), rs.getString("contato_nome"), rs.getString("contato_cargo"),
					rs.getString("contato_telefone"), rs.getString("contato_email"), rs.getBoolean("ativo"),
					rs.getInt("versao")))
			.optional()
			.orElseThrow(() -> ProblemaDosContratos.naoEncontrado(NAO_ENCONTRADO));
	}

	private static void conferirVersao(Atual atual, Integer versao) {
		if (versao != null && versao != atual.versao()) {
			throw ProblemaDosContratos.conflito(EDITADO_POR_OUTRA);
		}
	}

	/**
	 * RN-4: normaliza e confere cada campo. Na edição, o campo que não mudou não é conferido de novo (os
	 * clientes vindos da massa têm CNPJ fictício, sem os dígitos verificadores certos).
	 */
	private Dados validar(Dados pedido, Atual atual) {
		Map<String, String> erros = new LinkedHashMap<>();
		UUID proprio = atual == null ? null : atual.id();

		String nome = texto(pedido.nome());
		if (nome == null) {
			erros.put("nome", INFORME_O_NOME);
		}
		else if (nome.length() > 120) {
			erros.put("nome", "Use até 120 caracteres.");
		}
		else if (existe("lower(btrim(nome)) = lower(btrim(?))", nome, proprio)) {
			erros.put("nome", NOME_REPETIDO);
		}

		String cnpj = texto(pedido.cnpj());
		if (cnpj != null) {
			String digitos = cnpj.replaceAll("\\D", "");
			Optional<String> dono = digitos.length() == 14 ? donoDoCnpj(digitos, proprio) : Optional.empty();
			if (dono.isPresent()) {
				erros.put("cnpj", "Este CNPJ já está no cliente " + dono.get() + ".");
			}
			else if (atual != null && atual.cnpj() != null && digitos.equals(atual.cnpj().replaceAll("\\D", ""))) {
				cnpj = atual.cnpj();
			}
			else {
				Optional<String> valido = Formatos.cnpj(cnpj);
				if (valido.isEmpty()) {
					erros.put("cnpj", CNPJ_INVALIDO);
				}
				else {
					cnpj = Formatos.cnpjFormatado(valido.get());
				}
			}
		}

		String cidade = texto(pedido.cidade());
		if (cidade != null && !(atual != null && cidade.equals(atual.cidade()))) {
			if (cidade.length() > 80) {
				erros.put("cidade", "Use até 80 caracteres.");
			}
			else if (!cidade.matches("^[^/]*\\S\\s*/\\s*[A-Za-z]{2}$")) {
				erros.put("cidade", CIDADE_UF);
			}
			else {
				int barra = cidade.lastIndexOf('/');
				cidade = cidade.substring(0, barra).strip() + "/" + cidade.substring(barra + 1).strip().toUpperCase();
			}
		}

		String contatoNome = texto(pedido.contatoNome());
		if (contatoNome != null && contatoNome.length() > 120) {
			erros.put("contatoNome", "Use até 120 caracteres.");
		}
		String cargo = texto(pedido.contatoCargo());
		if (cargo != null && cargo.length() > 80) {
			erros.put("contatoCargo", "Use até 80 caracteres.");
		}
		String telefone = texto(pedido.contatoTelefone());
		if (telefone != null && !(atual != null && telefone.equals(atual.contatoTelefone()))) {
			Optional<String> formatado = Formatos.telefone(telefone);
			if (formatado.isEmpty()) {
				erros.put("contatoTelefone", TELEFONE_INVALIDO);
			}
			else {
				telefone = formatado.get();
			}
		}
		String email = texto(pedido.contatoEmail());
		if (email != null && !(atual != null && email.equals(atual.contatoEmail()))
				&& (email.length() > 120 || !Formatos.email(email))) {
			erros.put("contatoEmail", EMAIL_INVALIDO);
		}
		if (contatoNome != null && telefone == null && email == null) {
			erros.put("contatoTelefone", TELEFONE_OU_EMAIL);
		}
		if (contatoNome == null && (cargo != null || telefone != null || email != null)) {
			erros.put("contatoNome", NOME_DO_CONTATO);
		}
		if (!erros.isEmpty()) {
			throw ProblemaDosContratos.camposInvalidos(erros);
		}
		return new Dados(nome, cnpj, cidade, contatoNome, cargo, telefone, email);
	}

	private boolean existe(String condicao, String valor, UUID proprio) {
		return jdbc.sql("select exists (select 1 from movia.cliente where " + condicao + " and id is distinct from ?)")
			.param(valor)
			.param(proprio)
			.query(Boolean.class)
			.single();
	}

	private Optional<String> donoDoCnpj(String digitos, UUID proprio) {
		return jdbc.sql("""
				select nome from movia.cliente
				 where cnpj is not null and regexp_replace(cnpj, '[^0-9]', '', 'g') = ? and id is distinct from ?""")
			.param(digitos)
			.param(proprio)
			.query(String.class)
			.optional();
	}

	/** RN-22: uma linha por campo que mudou, com o rótulo e os valores como a tela mostra. */
	static List<Alteracao> diferencas(Dados antes, Dados depois) {
		List<Alteracao> alteracoes = new ArrayList<>();
		mudou(alteracoes, "Nome", antes == null ? null : antes.nome(), depois.nome());
		mudou(alteracoes, "CNPJ", antes == null ? null : antes.cnpj(), depois.cnpj());
		mudou(alteracoes, "Cidade", antes == null ? null : antes.cidade(), depois.cidade());
		mudou(alteracoes, "Nome do contato", antes == null ? null : antes.contatoNome(), depois.contatoNome());
		mudou(alteracoes, "Cargo do contato", antes == null ? null : antes.contatoCargo(), depois.contatoCargo());
		mudou(alteracoes, "Telefone do contato", antes == null ? null : antes.contatoTelefone(),
				depois.contatoTelefone());
		mudou(alteracoes, "E-mail do contato", antes == null ? null : antes.contatoEmail(), depois.contatoEmail());
		return alteracoes;
	}

	private static void mudou(List<Alteracao> alteracoes, String campo, String antes, String depois) {
		if (!Objects.equals(antes, depois)) {
			alteracoes.add(new Alteracao(campo, antes, depois, false));
		}
	}

	static String texto(String valor) {
		return valor == null || valor.isBlank() ? null : valor.strip();
	}

	/** RN-19: dois cadastros simultâneos com o mesmo nome ou CNPJ: a chave única recusa o segundo, com 422. */
	private static <T> T semRepetir(java.util.function.Supplier<T> gravacao) {
		try {
			return gravacao.get();
		}
		catch (DuplicateKeyException e) {
			String causa = String.valueOf(e.getMostSpecificCause().getMessage());
			if (causa.contains("cliente_cnpj_uk")) {
				throw ProblemaDosContratos.camposInvalidos(Map.of("cnpj", "Este CNPJ já está em outro cliente."));
			}
			throw ProblemaDosContratos.camposInvalidos(Map.of("nome", NOME_REPETIDO));
		}
	}

}
