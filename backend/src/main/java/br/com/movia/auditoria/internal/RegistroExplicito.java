package br.com.movia.auditoria.internal;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Component;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;

@Component
class RegistroExplicito implements RegistroDeHistorico {

	private final GravadorDeHistorico gravador;

	RegistroExplicito(GravadorDeHistorico gravador) {
		this.gravador = gravador;
	}

	@Override
	public void registrar(String entidade, UUID registroId, Operacao operacao, List<Alteracao> alteracoes,
			Map<String, String> detalhe, String motivo) {
		UUID empresa = EmpresaContexto.atual()
			.orElseThrow(() -> new IllegalStateException("Registro no histórico sem empresa no contexto"));
		gravador.gravar(new GravadorDeHistorico.Registro(empresa, Instant.now(), GravadorDeHistorico.autorAtual(),
				entidade, registroId, operacao, List.copyOf(alteracoes), detalhe, motivo));
	}

}
