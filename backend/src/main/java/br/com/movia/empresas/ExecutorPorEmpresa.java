package br.com.movia.empresas;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Executa uma tarefa de job em cada empresa ativa, uma de cada vez, cada uma na sua transação e
 * com o seu contexto. A falha numa empresa é registrada no log e não impede as demais.
 */
@Component
public class ExecutorPorEmpresa {

	private static final Logger log = LoggerFactory.getLogger(ExecutorPorEmpresa.class);

	private static final ScopedValue<String> TAREFA = ScopedValue.newInstance();

	private final ListagemPrivilegiadaDeEmpresas empresas;
	private final TransactionTemplate transacao;

	ExecutorPorEmpresa(ListagemPrivilegiadaDeEmpresas empresas, TransactionTemplate transacao) {
		this.empresas = empresas;
		this.transacao = transacao;
	}

	/** Nome da tarefa de job em execução, para registrar "Sistema" como autor no histórico. */
	public static Optional<String> tarefaAtual() {
		return TAREFA.isBound() ? Optional.of(TAREFA.get()) : Optional.empty();
	}

	public Resultado executarEmCadaEmpresaAtiva(String tarefa, Consumer<UUID> acao) {
		List<UUID> concluidas = new ArrayList<>();
		Map<UUID, RuntimeException> falhas = new LinkedHashMap<>();

		for (EmpresaResumo empresa : empresas.listarAtivas()) {
			try {
				ScopedValue.where(TAREFA, tarefa)
					.run(() -> EmpresaContexto.executarComo(empresa.id(),
							() -> transacao.executeWithoutResult(status -> acao.accept(empresa.id()))));
				concluidas.add(empresa.id());
			}
			catch (RuntimeException erro) {
				log.error("Tarefa '{}' falhou na empresa {} ({})", tarefa, empresa.id(), empresa.codigo(), erro);
				falhas.put(empresa.id(), erro);
			}
		}
		return new Resultado(List.copyOf(concluidas), Map.copyOf(falhas));
	}

	public record Resultado(List<UUID> concluidas, Map<UUID, RuntimeException> falhas) {
	}

}
