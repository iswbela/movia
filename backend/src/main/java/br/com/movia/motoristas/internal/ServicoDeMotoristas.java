package br.com.movia.motoristas.internal;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.LeiturasSensiveis;

/**
 * Leitura do cadastro de motoristas (demanda 013a). O isolamento entre empresas vem do banco (RLS):
 * as consultas não filtram por empresa, e o id de outra empresa simplesmente não é encontrado.
 */
@Service
class ServicoDeMotoristas {

	static final String ENTIDADE = "motorista";

	/** Campos que o "mostrar" revela: o nome na rota e o campo na entidade (RN-8). */
	private static final Map<String, CampoSensivel> SENSIVEIS = Map.of(
			"cpf", new CampoSensivel("cpf", Motorista::getCpf),
			"cnh", new CampoSensivel("cnhNumero", Motorista::getCnhNumero));

	private record CampoSensivel(String campo, Function<Motorista, String> valor) {
	}

	private final Motoristas motoristas;
	private final TransactionTemplate transacao;
	private final LeiturasSensiveis leituras;

	ServicoDeMotoristas(Motoristas motoristas, TransactionTemplate transacao, LeiturasSensiveis leituras) {
		this.motoristas = motoristas;
		this.transacao = transacao;
		this.leituras = leituras;
	}

	List<Motorista> listar() {
		return transacao.execute(s -> motoristas.findAll(Sort.by("nome")));
	}

	Motorista buscar(UUID id) {
		return transacao.execute(s -> carregar(id));
	}

	/**
	 * Devolve o valor completo do campo, depois de gravar a leitura na mesma transação. Se a
	 * gravação falhar, a exceção desfaz tudo e o valor não sai (falha fechada, RN-9).
	 */
	String mostrar(UUID id, String nomeDoCampo) {
		CampoSensivel campo = SENSIVEIS.get(nomeDoCampo);
		if (campo == null) {
			throw ProblemaDosMotoristas.campoDesconhecido();
		}
		return transacao.execute(s -> {
			Motorista motorista = carregar(id);
			leituras.registrar(ENTIDADE, motorista.getId(), campo.campo());
			return campo.valor().apply(motorista);
		});
	}

	private Motorista carregar(UUID id) {
		return motoristas.findById(id).orElseThrow(ProblemaDosMotoristas::naoEncontrado);
	}

}
