import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { filter } from 'rxjs';

import {
  Cliente,
  Contrato,
  ContratosService,
  ModeloDeCobranca,
  NOME_DO_TIPO,
  PedidoDoContrato,
  ROTULO_DO_MODELO,
  ResumoDoContrato,
  TipoDeVeiculo,
  dataBaseValida,
  diasPorExtenso,
  lerReais,
  terminaNoDiaSeguinte,
  valorNoCampo,
} from './contrato';
import { SEM_CONEXAO } from './painel-do-cliente';

export interface DadosDoPainelDoContrato {
  /** Contrato em edição; ausente no "Novo contrato". */
  contrato?: Contrato;
  /** Os clientes da empresa: só os ativos aparecem para escolha (RN-10). */
  clientes: Cliente[];
  /** Os contratos da empresa, inclusive os encerrados: aviso de número repetido. */
  contratos: ResumoDoContrato[];
  /** O cliente já escolhido (RN-5, "Cadastrar um contrato para este cliente"). */
  cliente?: string;
  /** Os ids dos turnos com linhas, viagens ou passageiros ligados (RN-11). */
  turnosEmUso?: string[];
}

export type ResultadoDoPainelDoContrato =
  | { tipo: 'cadastrado'; contrato: Contrato }
  | { tipo: 'editado'; contrato: Contrato; mudancas: number };

type Passo = 1 | 2 | 3;

const DIAS = [
  { valor: 1, rotulo: 'Seg', nome: 'segunda' },
  { valor: 2, rotulo: 'Ter', nome: 'terça' },
  { valor: 3, rotulo: 'Qua', nome: 'quarta' },
  { valor: 4, rotulo: 'Qui', nome: 'quinta' },
  { valor: 5, rotulo: 'Sex', nome: 'sexta' },
  { valor: 6, rotulo: 'Sáb', nome: 'sábado' },
  { valor: 7, rotulo: 'Dom', nome: 'domingo' },
];

const TIPOS: { valor: TipoDeVeiculo; rotulo: string }[] = [
  { valor: 'onibus', rotulo: 'Ônibus' },
  { valor: 'micro', rotulo: 'Micro' },
  { valor: 'van', rotulo: 'Van' },
];

const INDICES = ['IPCA', 'INPC', 'IGP-M'];

/** Em que passo fica cada campo (RN-9): um erro nele volta o painel para o passo. */
function passoDoCampo(campo: string): Passo {
  if (
    /^(cliente|numero|objeto|vigenciaInicio|vigenciaFim|diasDaSemana|turnos)/.test(campo)
  ) {
    return 1;
  }
  if (
    /^(cobrancaModelo|veiculos|valorPorViagem|valorPorKm|minimoMensal|valorViagemExtra|glosa|toleranciaAtrasoMin)/.test(
      campo,
    )
  ) {
    return 2;
  }
  return 3;
}

type GrupoDoTurno = FormGroup<{
  id: FormControl<string>;
  codigo: FormControl<string>;
  inicio: FormControl<string>;
  fim: FormControl<string>;
}>;

type GrupoDoVeiculo = FormGroup<{
  tipo: FormControl<TipoDeVeiculo | ''>;
  quantidade: FormControl<string>;
  valorMensal: FormControl<string>;
}>;

/**
 * Painel lateral "Novo contrato" / "Editar contrato" (014c RN-9 a RN-14), em 3 passos como o "Novo ônibus":
 * 1. Contrato e turnos · 2. Cobrança e glosas · 3. Exigências e reajuste. Volta a um passo sem perder o que foi
 * digitado; "Salvar contrato" confere os 3 e volta ao primeiro com erro. Valida na tela com as mesmas
 * mensagens do servidor, que valida tudo de novo.
 */
@Component({
  selector: 'mv-painel-do-contrato',
  imports: [ReactiveFormsModule],
  templateUrl: './painel-do-contrato.html',
  styleUrls: ['../frota/painel-do-onibus.scss', './paineis.scss'],
})
export class PainelDoContrato {
  private readonly dados = inject<DadosDoPainelDoContrato>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<ResultadoDoPainelDoContrato>>(DialogRef);
  private readonly servico = inject(ContratosService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly edicao = this.dados.contrato;
  protected readonly titulo = this.edicao ? `Editar contrato ${this.edicao.numero}` : 'Novo contrato';
  protected readonly dias = DIAS;
  protected readonly tipos = TIPOS;
  protected readonly indices = INDICES;
  protected readonly nomeDoTipo = NOME_DO_TIPO;
  protected readonly modelos = (Object.keys(ROTULO_DO_MODELO) as ModeloDeCobranca[]).map((valor) => ({
    valor,
    rotulo: ROTULO_DO_MODELO[valor],
  }));
  private readonly emUso = new Set(this.dados.turnosEmUso ?? []);
  /** Os horários de cada turno gravado, para o aviso "As viagens já marcadas não mudam de horário." (RN-11). */
  private readonly horariosGravados = new Map(
    (this.edicao?.turnos ?? []).filter((t) => t.id).map((t) => [t.id!, `${t.inicio}–${t.fim}`]),
  );
  /** Só os ativos (RN-10); na edição, o cliente do contrato, só para leitura. */
  protected readonly clientesAtivos = this.dados.clientes
    .filter((c) => c.ativo !== false)
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  /** Contrato que já começou pede motivo (RN-14). */
  protected readonly pedeMotivo = !!this.edicao && this.edicao.situacao !== 'A_INICIAR';

  protected readonly form = this.criarFormulario();

  protected readonly passo = signal<Passo>(1);
  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly tentouSalvar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly errosDoServidor = signal<Record<string, string>>({});
  protected readonly perguntandoDescartar = signal(false);
  private readonly tocados = signal<ReadonlySet<string>>(new Set());

  protected readonly erros = computed<Record<string, string>>(() => {
    this.valores();
    return this.validar();
  });

  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);
  protected readonly diasPorExtenso = computed(() => {
    const dias = this.valores().dias ?? [];
    return dias.length ? diasPorExtenso(dias) : '';
  });
  protected readonly modelo = computed(() => this.valores().cobrancaModelo ?? '');
  protected readonly indice = computed(() => this.valores().reajusteIndice ?? '');
  protected readonly mudouHorarioEmUso = computed(() =>
    (this.valores().turnos ?? []).some(
      (t) =>
        !!t.id &&
        this.emUso.has(t.id) &&
        this.horariosGravados.get(t.id) !== `${t.inicio}–${t.fim}`,
    ),
  );

  constructor() {
    this.dialogo.disableClose = true;
    const destruir = inject(DestroyRef);
    this.dialogo.keydownEvents
      .pipe(
        filter((e) => e.key === 'Escape'),
        takeUntilDestroyed(destruir),
      )
      .subscribe(() => this.cancelar());
    this.dialogo.backdropClick.pipe(takeUntilDestroyed(destruir)).subscribe(() => this.cancelar());
  }

  private criarFormulario() {
    const c = this.edicao;
    const cobranca = c?.cobranca ?? null;
    const indice = c?.reajuste?.indice ?? null;
    const veiculos = cobranca?.veiculos ?? [];
    return this.fb.group({
      cliente: c?.cliente.id ?? this.dados.cliente ?? '',
      numero: c?.numero ?? '',
      objeto: c?.objeto ?? '',
      vigenciaInicio: c?.vigenciaInicio ?? '',
      vigenciaFim: c?.vigenciaFim ?? '',
      dias: this.fb.control<number[]>(c?.diasDaSemana ?? []),
      turnos: this.fb.array<GrupoDoTurno>(
        (c?.turnos ?? [{ codigo: '', inicio: '', fim: '' }]).map((t) =>
          this.grupoDoTurno(t.id ?? '', t.codigo, t.inicio, t.fim),
        ),
      ),
      cobrancaModelo: this.fb.control<ModeloDeCobranca | ''>(cobranca?.modelo ?? ''),
      veiculos: this.fb.array<GrupoDoVeiculo>(
        (veiculos.length ? veiculos : [{ tipo: 'onibus' as TipoDeVeiculo, quantidade: null, valorMensal: null }]).map(
          (v) =>
            this.grupoDoVeiculo(
              v.tipo,
              v.quantidade == null ? '' : String(v.quantidade),
              valorNoCampo(v.valorMensal),
            ),
        ),
      ),
      valorPorViagem: valorNoCampo(cobranca?.valorPorViagem),
      valorPorKm: valorNoCampo(cobranca?.valorPorKm),
      minimoMensal: valorNoCampo(cobranca?.minimoMensal),
      valorViagemExtra: valorNoCampo(cobranca?.valorViagemExtra),
      glosaViagemNaoRealizada: valorNoCampo(cobranca?.glosaViagemNaoRealizada),
      glosaAtraso: valorNoCampo(cobranca?.glosaAtraso),
      toleranciaAtrasoMin: c ? String(c.toleranciaAtrasoMin) : '',
      idadeMaximaVeiculoAnos: c?.exigencias.idadeMaximaVeiculoAnos != null ? String(c.exigencias.idadeMaximaVeiculoAnos) : '',
      tiposAceitos: this.fb.control<TipoDeVeiculo[]>(c?.exigencias.tiposAceitos ?? []),
      arCondicionado: c?.exigencias.arCondicionado ?? false,
      outrasExigencias: (c?.exigencias.outras ?? []).join('\n'),
      reajusteIndice: indice == null ? 'sem' : INDICES.includes(indice) ? indice : 'outro',
      reajusteOutro: indice != null && !INDICES.includes(indice) ? indice : '',
      reajusteDataBase: c?.reajuste?.dataBase ?? '',
      motivo: '',
    });
  }

  private grupoDoTurno(id: string, codigo: string, inicio: string, fim: string): GrupoDoTurno {
    return this.fb.group({ id, codigo, inicio, fim });
  }

  private grupoDoVeiculo(tipo: TipoDeVeiculo | '', quantidade: string, valorMensal: string): GrupoDoVeiculo {
    return this.fb.group({ tipo: this.fb.control<TipoDeVeiculo | ''>(tipo), quantidade, valorMensal });
  }

  protected get turnos(): FormArray<GrupoDoTurno> {
    return this.form.controls.turnos;
  }

  protected get veiculos(): FormArray<GrupoDoVeiculo> {
    return this.form.controls.veiculos;
  }

  protected nomeDoCliente(): string {
    return this.edicao?.cliente.nome ?? '';
  }

  protected turnoEmUso(i: number): boolean {
    const id = this.turnos.at(i).controls.id.value;
    return !!id && this.emUso.has(id);
  }

  protected terminaNoDiaSeguinte(i: number): boolean {
    return terminaNoDiaSeguinte(this.turnos.at(i).getRawValue());
  }

  /** As mesmas regras do servidor (RN-10 a RN-14), um erro por campo. */
  private validar(): Record<string, string> {
    const v = this.form.getRawValue();
    const e: Record<string, string> = {};
    if (!this.edicao && !v.cliente) {
      e['cliente'] = 'Escolha um cliente.';
    }
    const numero = v.numero.trim();
    const repetido = this.dados.contratos.find((c) => c.numero === numero && c.id !== this.edicao?.id);
    if (!numero) {
      e['numero'] = 'Informe o número do contrato.';
    } else if (repetido) {
      e['numero'] = `Já existe o contrato ${numero} nesta empresa.`;
    }
    if (!v.vigenciaInicio) {
      e['vigenciaInicio'] = 'Informe o início da vigência.';
    }
    if (!v.vigenciaFim) {
      e['vigenciaFim'] = 'Informe o fim da vigência.';
    } else if (v.vigenciaInicio && v.vigenciaFim < v.vigenciaInicio) {
      e['vigenciaFim'] = 'O fim da vigência não pode ser antes do início.';
    }
    if (v.dias.length === 0) {
      e['diasDaSemana'] = 'Marque pelo menos um dia de operação.';
    }
    if (v.turnos.length === 0) {
      e['turnos'] = 'Cadastre pelo menos um turno.';
    }
    const codigos = new Set<string>();
    v.turnos.forEach((t, i) => {
      const codigo = t.codigo.trim();
      if (!codigo) {
        e[`turnos.${i}.codigo`] = 'Informe o código do turno.';
      } else if (codigos.has(codigo)) {
        e[`turnos.${i}.codigo`] = `Já existe o turno ${codigo} neste contrato.`;
      }
      codigos.add(codigo);
      if (!/^\d{2}:\d{2}$/.test(t.inicio)) {
        e[`turnos.${i}.inicio`] = 'Informe o horário no formato HH:MM.';
      }
      if (!/^\d{2}:\d{2}$/.test(t.fim)) {
        e[`turnos.${i}.fim`] = 'Informe o horário no formato HH:MM.';
      }
    });

    if (!v.cobrancaModelo) {
      e['cobrancaModelo'] = 'Escolha a forma de cobrança.';
    }
    const positivo = (campo: string, texto: string, obrigatorio: boolean) => {
      const valor = lerReais(texto);
      if (valor == null ? obrigatorio : Number.isNaN(valor) || valor <= 0) {
        e[campo] = 'Informe um valor maior que zero.';
      }
    };
    if (v.cobrancaModelo === 'fixo_mensal_por_veiculo') {
      if (v.veiculos.length === 0) {
        e['veiculos'] = 'Cadastre pelo menos um tipo de veículo.';
      }
      const tipos = new Set<string>();
      v.veiculos.forEach((x, i) => {
        if (!x.tipo) {
          e[`veiculos.${i}.tipo`] = 'Escolha o tipo de veículo.';
        } else if (tipos.has(x.tipo)) {
          e[`veiculos.${i}.tipo`] = `O tipo ${NOME_DO_TIPO[x.tipo]} já está na lista.`;
        }
        tipos.add(x.tipo);
        const q = Number(x.quantidade);
        if (!/^\d+$/.test(x.quantidade.trim()) || q < 1 || q > 99) {
          e[`veiculos.${i}.quantidade`] = 'A quantidade vai de 1 a 99.';
        }
        positivo(`veiculos.${i}.valorMensal`, x.valorMensal, true);
      });
    } else if (v.cobrancaModelo === 'por_viagem') {
      positivo('valorPorViagem', v.valorPorViagem, true);
    } else if (v.cobrancaModelo === 'por_km') {
      positivo('valorPorKm', v.valorPorKm, true);
      const minimo = lerReais(v.minimoMensal);
      if (minimo != null && (Number.isNaN(minimo) || minimo < 0)) {
        e['minimoMensal'] = 'O mínimo vai de R$ 0,00 em diante.';
      }
    }
    positivo('valorViagemExtra', v.valorViagemExtra, false);
    positivo('glosaViagemNaoRealizada', v.glosaViagemNaoRealizada, false);
    positivo('glosaAtraso', v.glosaAtraso, false);
    const tolerancia = v.toleranciaAtrasoMin.trim();
    if (!tolerancia) {
      e['toleranciaAtrasoMin'] = 'Informe a tolerância.';
    } else if (!/^\d+$/.test(tolerancia) || Number(tolerancia) > 120) {
      e['toleranciaAtrasoMin'] = 'A tolerância vai de 0 a 120 minutos.';
    }

    const idade = v.idadeMaximaVeiculoAnos.trim();
    if (idade && (!/^\d+$/.test(idade) || Number(idade) < 1 || Number(idade) > 40)) {
      e['idadeMaximaVeiculoAnos'] = 'A idade máxima vai de 1 a 40 anos.';
    }
    const outras = v.outrasExigencias.split('\n').filter((l) => l.trim());
    if (outras.length > 10) {
      e['outrasExigencias'] = 'Use até 10 exigências.';
    } else if (outras.some((l) => l.trim().length > 200)) {
      e['outrasExigencias'] = 'Use até 200 caracteres em cada exigência.';
    }
    if (!v.reajusteIndice) {
      e['reajusteIndice'] = 'Escolha o índice de reajuste ou "Sem reajuste".';
    } else if (v.reajusteIndice !== 'sem') {
      if (v.reajusteIndice === 'outro' && !v.reajusteOutro.trim()) {
        e['reajusteIndice'] = 'Informe o nome do índice.';
      }
      const base = v.reajusteDataBase.trim();
      if (!base) {
        e['reajusteDataBase'] = 'Informe a data-base do reajuste.';
      } else if (!dataBaseValida(base)) {
        e['reajusteDataBase'] = 'Escolha um dia que exista em todos os anos.';
      }
    }
    // Sem mudança, o servidor responde "Nada mudou" sem pedir o motivo (RN-14).
    if (this.pedeMotivo && this.form.dirty && !v.motivo.trim()) {
      e['motivo'] = 'Informe o motivo.';
    }
    return e;
  }

  protected erroDe(campo: string): string | null {
    const servidor = this.errosDoServidor()[campo];
    if (servidor) {
      return servidor;
    }
    return this.tentouSalvar() || this.tocados().has(campo) ? (this.erros()[campo] ?? null) : null;
  }

  protected tocou(campo: string): void {
    this.tocados.set(new Set([...this.tocados(), campo]));
  }

  protected digitou(campo: string): void {
    if (this.errosDoServidor()[campo]) {
      const resto = { ...this.errosDoServidor() };
      delete resto[campo];
      this.errosDoServidor.set(resto);
    }
    this.falha.set(null);
    this.perguntandoDescartar.set(false);
  }

  protected marcarDia(dia: number): void {
    const atual = this.form.controls.dias.value;
    this.form.controls.dias.setValue(
      atual.includes(dia) ? atual.filter((d) => d !== dia) : [...atual, dia].sort((a, b) => a - b),
    );
    this.form.markAsDirty();
    this.digitou('diasDaSemana');
  }

  protected marcarTipoAceito(tipo: TipoDeVeiculo): void {
    const atual = this.form.controls.tiposAceitos.value;
    this.form.controls.tiposAceitos.setValue(
      atual.includes(tipo) ? atual.filter((t) => t !== tipo) : [...atual, tipo],
    );
    this.form.markAsDirty();
  }

  protected escolherModelo(modelo: ModeloDeCobranca): void {
    this.form.controls.cobrancaModelo.setValue(modelo);
    this.form.markAsDirty();
    this.digitou('cobrancaModelo');
  }

  protected escolherAr(valor: boolean): void {
    this.form.controls.arCondicionado.setValue(valor);
    this.form.markAsDirty();
  }

  protected escolherIndice(indice: string): void {
    this.form.controls.reajusteIndice.setValue(indice);
    if (indice === 'sem') {
      this.form.controls.reajusteDataBase.setValue('');
    }
    this.form.markAsDirty();
    this.digitou('reajusteIndice');
  }

  protected incluirTurno(): void {
    this.turnos.push(this.grupoDoTurno('', '', '', ''));
    this.form.markAsDirty();
  }

  protected removerTurno(i: number): void {
    if (this.turnoEmUso(i)) {
      return;
    }
    this.turnos.removeAt(i);
    this.form.markAsDirty();
  }

  protected incluirVeiculo(): void {
    const usados = new Set(this.veiculos.getRawValue().map((v) => v.tipo));
    const livre = TIPOS.find((t) => !usados.has(t.valor))?.valor ?? '';
    this.veiculos.push(this.grupoDoVeiculo(livre, '', ''));
    this.form.markAsDirty();
  }

  protected removerVeiculo(i: number): void {
    this.veiculos.removeAt(i);
    this.form.markAsDirty();
  }

  /** O valor digitado volta formatado ("58500" vira "58.500,00", CA-22). */
  protected formatarValor(controle: FormControl<string>, campo: string): void {
    const valor = lerReais(controle.value);
    if (valor != null && !Number.isNaN(valor)) {
      controle.setValue(valorNoCampo(valor));
    }
    this.tocou(campo);
  }

  protected temErroNoPasso(passo: Passo): boolean {
    return Object.keys(this.erros()).some((c) => passoDoCampo(c) === passo);
  }

  /** Dá para ir e voltar entre os passos sem perder o que foi digitado (RN-9). */
  protected irPara(passo: Passo): void {
    this.passo.set(passo);
  }

  protected continuar(): void {
    const atual = this.passo();
    if (atual < 3) {
      this.passo.set((atual + 1) as Passo);
    }
  }

  protected cancelar(): void {
    if (this.form.dirty && !this.perguntandoDescartar()) {
      this.perguntandoDescartar.set(true);
      return;
    }
    this.dialogo.close();
  }

  protected salvar(): void {
    if (this.salvando()) {
      return;
    }
    if (this.passo() < 3) {
      this.continuar();
      return;
    }
    this.tentouSalvar.set(true);
    const erros = Object.keys(this.erros());
    if (erros.length > 0) {
      this.passo.set(Math.min(...erros.map(passoDoCampo)) as Passo);
      return;
    }
    this.salvando.set(true);
    this.falha.set(null);
    const pedido = this.pedido();
    const edicao = this.edicao;
    if (edicao) {
      this.servico.editar(edicao.id, pedido).subscribe({
        next: (r) => this.dialogo.close({ tipo: 'editado', contrato: r.contrato, mudancas: r.mudancas }),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
    } else {
      this.servico.cadastrar(pedido).subscribe({
        next: (contrato) => this.dialogo.close({ tipo: 'cadastrado', contrato }),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
    }
  }

  private pedido(): PedidoDoContrato {
    const v = this.form.getRawValue();
    const modelo = v.cobrancaModelo || null;
    const reais = (texto: string) => lerReais(texto);
    const indice =
      v.reajusteIndice === 'sem' || !v.reajusteIndice
        ? null
        : v.reajusteIndice === 'outro'
          ? v.reajusteOutro.trim()
          : v.reajusteIndice;
    return {
      versao: this.edicao?.versao,
      motivo: v.motivo.trim() || null,
      cliente: this.edicao?.cliente.id ?? (v.cliente || null),
      numero: v.numero.trim(),
      objeto: v.objeto.trim() || null,
      vigenciaInicio: v.vigenciaInicio || null,
      vigenciaFim: v.vigenciaFim || null,
      diasDaSemana: v.dias,
      turnos: v.turnos.map((t) => ({
        ...(t.id ? { id: t.id } : {}),
        codigo: t.codigo.trim(),
        inicio: t.inicio,
        fim: t.fim,
      })),
      cobrancaModelo: modelo,
      // Ao trocar a forma de cobrança, os valores da anterior saem ao salvar (RN-12).
      veiculos:
        modelo === 'fixo_mensal_por_veiculo'
          ? v.veiculos.map((x) => ({
              tipo: x.tipo || null,
              quantidade: x.quantidade.trim() ? Number(x.quantidade) : null,
              valorMensal: reais(x.valorMensal),
            }))
          : [],
      valorPorViagem: modelo === 'por_viagem' ? reais(v.valorPorViagem) : null,
      valorPorKm: modelo === 'por_km' ? reais(v.valorPorKm) : null,
      minimoMensal: modelo === 'por_km' ? reais(v.minimoMensal) : null,
      valorViagemExtra: reais(v.valorViagemExtra),
      glosaViagemNaoRealizada: reais(v.glosaViagemNaoRealizada),
      glosaAtraso: reais(v.glosaAtraso),
      toleranciaAtrasoMin: v.toleranciaAtrasoMin.trim() ? Number(v.toleranciaAtrasoMin) : null,
      idadeMaximaVeiculoAnos: v.idadeMaximaVeiculoAnos.trim() ? Number(v.idadeMaximaVeiculoAnos) : null,
      tiposAceitos: TIPOS.map((t) => t.valor).filter((t) => v.tiposAceitos.includes(t)),
      arCondicionado: v.arCondicionado,
      outrasExigencias: v.outrasExigencias
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l),
      reajusteIndice: indice,
      reajusteDataBase: indice ? v.reajusteDataBase.trim() : null,
    };
  }

  private recusado(erro: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = erro.error as { title?: string; erros?: Record<string, string> } | null;
    if (erro.status === 422 && corpo?.erros) {
      this.errosDoServidor.set(corpo.erros);
      this.tentouSalvar.set(true);
      this.passo.set(Math.min(...Object.keys(corpo.erros).map(passoDoCampo)) as Passo);
      return;
    }
    if (erro.status === 409 || erro.status === 403 || erro.status === 404 || erro.status === 422) {
      this.falha.set(corpo?.title ?? 'Não foi possível salvar.');
      return;
    }
    this.falha.set(SEM_CONEXAO);
  }
}
