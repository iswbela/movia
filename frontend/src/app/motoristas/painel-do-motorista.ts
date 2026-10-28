import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { Observable, map } from 'rxjs';

import { Relogio } from '../compartilhado/relogio';
import { DocumentosService, LinhaDeDocumento, donoMotorista } from '../documentos/documento';
import { PassoDocumentos } from '../documentos/passo-documentos';
import {
  CargoDaLista,
  CategoriaDaCnh,
  DadosDaFicha,
  DadosDoMotorista,
  MotoristasService,
  cpfValido,
  dataDigitada,
  mascararTelefone,
  telefoneValido,
  textoDaData,
} from './motorista';

export interface DadosDoPainel {
  /** Operador em edição; ausente no "Novo operador". */
  motorista?: DadosDaFicha;
}

export type ResultadoDoPainel =
  | { tipo: 'cadastrado'; motorista: DadosDaFicha }
  | { tipo: 'editado'; mudancas: number; motorista: DadosDaFicha };

type Campo = 'cargoId' | 'nome' | 'cpf' | 'telefone' | 'cnhNumero' | 'cnhCategoria' | 'admissao';

const so = (texto: string) => texto.replace(/\D/g, '');

/**
 * Painel lateral "Novo operador" / "Editar operador" (013b, RN-12; 051a, RN-2), no padrão do painel do
 * ônibus, com o Cargo logo depois do Nome (051a, RN-5) e a CNH obrigatória só para o cargo Motorista
 * (RN-6), com os passos "1. Dados" e "2. Documentos" (011c, RN-12): os documentos são gravados junto
 * com o cadastro, tudo ou nada. Valida na tela com as mesmas mensagens do servidor, que valida tudo
 * de novo. CPF e CNH repetidos só aparecem depois de salvar, porque a tela não conhece os números
 * dos outros.
 */
@Component({
  selector: 'mv-painel-do-motorista',
  imports: [ReactiveFormsModule, PassoDocumentos],
  templateUrl: './painel-do-motorista.html',
  styleUrls: ['../frota/painel-do-onibus.scss', './painel-do-motorista.scss'],
})
export class PainelDoMotorista implements OnInit {
  private readonly dados = inject<DadosDoPainel>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<ResultadoDoPainel>>(DialogRef);
  private readonly servico = inject(MotoristasService);
  private readonly documentos = inject(DocumentosService);
  protected readonly hoje = hojeEmSaoPaulo(inject(Relogio).agora());

  /** Passo atual: "1. Dados" ou "2. Documentos" (011c, RN-12). */
  protected readonly passo = signal<1 | 2>(1);
  protected readonly linhasDosDocumentos = signal<LinhaDeDocumento[] | null>(null);
  protected readonly estadoDosDocumentos = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly errosDosDocumentos = signal<Record<string, string>>({});
  private readonly passoDocumentos = viewChild(PassoDocumentos);

  protected readonly edicao = this.dados.motorista;
  protected readonly titulo = this.edicao ? 'Editar operador' : 'Novo operador';
  protected readonly categorias: CategoriaDaCnh[] = ['D', 'E'];
  /** No editar, CPF e CNH ficam mascarados até "Trocar" (RN-13); sem CNH gravada, o campo já abre vazio. */
  protected readonly trocandoCpf = signal(!this.edicao);
  protected readonly trocandoCnh = signal(!this.edicao || !this.edicao.cnhNumeroMascarado);
  /** O operador em edição já tem CNH: só então há "Trocar" e "Manter o atual". */
  protected readonly temCnhGravada = !!this.edicao?.cnhNumeroMascarado;

  /** Os cargos do cliente para o seletor (051a, RN-5). */
  protected readonly cargos = signal<CargoDaLista[]>([]);
  protected readonly estadoDosCargos = signal<'carregando' | 'pronto' | 'erro'>('carregando');

  protected readonly form = inject(NonNullableFormBuilder).group({
    cargoId: this.edicao?.cargo?.id ?? '',
    nome: this.edicao?.nome ?? '',
    cpf: '',
    telefone: mascararTelefone(this.edicao?.telefone ?? ''),
    cnhNumero: '',
    cnhCategoria: (this.edicao?.cnhCategoria ?? null) as CategoriaDaCnh | null,
    admissao: this.edicao?.admissao ? textoDaData(this.edicao.admissao) : '',
  });

  private readonly valores = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  protected readonly tentouSalvar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly errosDoServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly falha = signal<string | null>(null);

  /**
   * O cargo escolhido é o Motorista: só então número e categoria da CNH são obrigatórios, e a marca muda
   * na hora (051a, RN-6). Antes de os cargos chegarem, vale o cargo gravado do operador.
   */
  protected readonly exigeCnh = computed(() => {
    const id = this.valores().cargoId ?? this.form.controls.cargoId.value;
    const cargo = this.cargos().find((c) => c.id === id);
    if (cargo) {
      return cargo.codigoPadrao === 'motorista';
    }
    return this.edicao?.cargo?.id === id && this.edicao.cargo?.padrao === 'motorista';
  });

  /** A marca ao lado da CNH: "*" no Motorista, "(opcional)" nos outros cargos, nada sem cargo escolhido. */
  protected readonly marcaDaCnh = computed<'obrigatorio' | 'opcional' | null>(() => {
    const id = this.valores().cargoId ?? this.form.controls.cargoId.value;
    if (!id) {
      return null;
    }
    return this.exigeCnh() ? 'obrigatorio' : 'opcional';
  });

  private readonly erros = computed<Partial<Record<Campo, string>>>(() => {
    const v = { ...this.form.getRawValue(), ...this.valores() };
    const erros: Partial<Record<Campo, string>> = {};
    if (!v.cargoId || !this.cargos().some((c) => c.id === v.cargoId)) {
      erros.cargoId = 'Escolha o cargo';
    }
    const exige = this.exigeCnh();
    const nome = (v.nome ?? '').trim().replace(/\s+/g, ' ');
    if (!nome) {
      erros.nome = 'Informe o nome';
    } else if (nome.length > 120) {
      erros.nome = 'Use até 120 caracteres';
    }
    if (this.trocandoCpf()) {
      const cpf = so(v.cpf ?? '');
      if (!cpf) {
        erros.cpf = 'Informe o CPF';
      } else if (!cpfValido(cpf)) {
        erros.cpf = 'CPF inválido. Confira os números.';
      }
    }
    const telefone = so(v.telefone ?? '');
    if (!telefone) {
      erros.telefone = 'Informe o telefone';
    } else if (!telefoneValido(telefone)) {
      erros.telefone = 'Telefone com DDD, ex.: (31) 91234-5678';
    }
    if (this.trocandoCnh()) {
      const cnh = so(v.cnhNumero ?? '');
      if (!cnh) {
        if (exige) {
          erros.cnhNumero = 'Informe o número da CNH';
        }
      } else if (!/^\d{11}$/.test(cnh)) {
        erros.cnhNumero = 'A CNH tem 11 números';
      }
    }
    if (!v.cnhCategoria && exige) {
      erros.cnhCategoria = 'Escolha a categoria da CNH';
    }
    const admissao = (v.admissao ?? '').trim();
    if (admissao) {
      const iso = dataDigitada(admissao);
      if (!iso) {
        erros.admissao = 'Informe uma data válida (dd/mm/aaaa)';
      } else if (iso > this.hoje) {
        erros.admissao = 'A admissão não pode ser depois de hoje';
      }
    }
    return erros;
  });

  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);

  /** O aviso de data já passada usa o nome digitado (011c, RN-12). */
  protected readonly avisoDeDataPassada = computed(() => {
    const nome = (this.valores().nome ?? '').trim().replace(/\s+/g, ' ');
    return donoMotorista('', nome).avisoDeDataPassada;
  });

  /** "1 documento sem data — pode completar depois.", contando só os obrigatórios. */
  protected readonly dicaDosDocumentos = computed(() => {
    const n = this.passoDocumentos()?.semData() ?? 0;
    if (n === 0) {
      return null;
    }
    return `${n} ${n === 1 ? 'documento' : 'documentos'} sem data — pode completar depois.`;
  });

  ngOnInit(): void {
    this.carregarCargos();
  }

  protected carregarCargos(): void {
    this.estadoDosCargos.set('carregando');
    this.servico.cargos().subscribe({
      next: (cargos) => {
        this.cargos.set(cargos);
        this.estadoDosCargos.set('pronto');
      },
      error: () => this.estadoDosCargos.set('erro'),
    });
  }

  protected erroDe(campo: Campo): string | null {
    const servidor = this.errosDoServidor()[campo];
    if (servidor) {
      return servidor;
    }
    return this.tentouSalvar() || this.tocados().has(campo) ? (this.erros()[campo] ?? null) : null;
  }

  protected tocou(campo: Campo): void {
    this.tocados.set(new Set([...this.tocados(), campo]));
  }

  protected digitou(campo: Campo): void {
    if (this.errosDoServidor()[campo]) {
      const resto = { ...this.errosDoServidor() };
      delete resto[campo];
      this.errosDoServidor.set(resto);
    }
    this.falha.set(null);
  }

  /** Formata o telefone enquanto o usuário digita ou cola (RN-12). */
  protected digitouTelefone(): void {
    const campo = this.form.controls.telefone;
    const formatado = mascararTelefone(campo.value);
    if (formatado !== campo.value) {
      campo.setValue(formatado);
    }
    this.digitou('telefone');
  }

  /** Fora do cargo Motorista, clicar de novo na categoria marcada a desmarca (CNH opcional, 051a RN-6). */
  protected escolherCategoria(categoria: CategoriaDaCnh): void {
    const campo = this.form.controls.cnhCategoria;
    campo.setValue(campo.value === categoria && !this.exigeCnh() ? null : categoria);
    this.digitou('cnhCategoria');
  }

  /** "Trocar" abre o campo vazio; "Manter o atual" volta à máscara (RN-13). */
  protected alternarTroca(campo: 'cpf' | 'cnhNumero'): void {
    const trocando = campo === 'cpf' ? this.trocandoCpf : this.trocandoCnh;
    trocando.set(!trocando());
    this.form.controls[campo].setValue('');
    this.digitou(campo);
    const tocados = new Set(this.tocados());
    tocados.delete(campo);
    this.tocados.set(tocados);
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  /** O passo Documentos só abre com os dados válidos (011c, RN-7). */
  protected irPara(passo: 1 | 2): void {
    if (passo === 1) {
      this.passo.set(1);
      return;
    }
    this.tentouSalvar.set(true);
    if (this.temErro()) {
      return;
    }
    this.tentouSalvar.set(false);
    this.passo.set(2);
    if (!this.linhasDosDocumentos()) {
      this.carregarDocumentos();
    }
  }

  protected carregarDocumentos(): void {
    this.estadoDosDocumentos.set('carregando');
    const edicao = this.edicao;
    const pedido: Observable<LinhaDeDocumento[]> = edicao
      ? this.documentos.listar(donoMotorista(edicao.id, edicao.nome)).pipe(map((a) => a.linhas))
      : this.servico.tiposDeDocumento();
    pedido.subscribe({
      next: (linhas) => {
        this.linhasDosDocumentos.set(linhas);
        this.estadoDosDocumentos.set('pronto');
      },
      error: () => this.estadoDosDocumentos.set('erro'),
    });
  }

  protected salvar(): void {
    if (this.salvando()) {
      return;
    }
    if (this.passo() === 1) {
      this.irPara(2);
      return;
    }
    this.tentouSalvar.set(true);
    const passo = this.passoDocumentos();
    const documentosValidos = passo ? passo.conferirTudo() : true;
    if (this.temErro() || !documentosValidos) {
      if (this.temErro()) {
        this.passo.set(1);
      }
      return;
    }
    const v = this.form.getRawValue();
    const dados: DadosDoMotorista = {
      cargoId: v.cargoId,
      nome: v.nome.trim().replace(/\s+/g, ' '),
      cpf: this.trocandoCpf() ? so(v.cpf) : null,
      telefone: so(v.telefone),
      cnhNumero: this.trocandoCnh() ? so(v.cnhNumero) : null,
      cnhCategoria: v.cnhCategoria,
      admissao: v.admissao.trim() ? dataDigitada(v.admissao) : null,
    };
    const { linhas, arquivos } = passo ? passo.paraEnviar() : { linhas: [], arquivos: [] };
    this.salvando.set(true);
    this.falha.set(null);
    const edicao = this.edicao;
    if (edicao) {
      this.servico.editarComDocumentos(edicao.id, edicao.versao, dados, linhas, arquivos).subscribe({
        next: (r) =>
          this.dialogo.close({ tipo: 'editado', mudancas: r.mudancas, motorista: r.motorista }),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
    } else {
      this.servico.cadastrarComDocumentos(dados, linhas, arquivos).subscribe({
        next: (motorista) => this.dialogo.close({ tipo: 'cadastrado', motorista }),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
    }
  }

  private recusado(erro: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = erro.error as { title?: string; erros?: Partial<Record<Campo, string>> } | null;
    if (erro.status === 422 && corpo?.erros) {
      const doCadastro: Record<string, string> = {};
      const dosDocumentos: Record<string, string> = {};
      for (const [campo, mensagem] of Object.entries(corpo.erros)) {
        if (mensagem) {
          (campo.startsWith('documentos.') ? dosDocumentos : doCadastro)[campo] = mensagem;
        }
      }
      this.errosDoServidor.set(doCadastro as Partial<Record<Campo, string>>);
      this.errosDosDocumentos.set(dosDocumentos);
      // O painel mostra o passo em que está o erro (011c, RN-11).
      this.passo.set(Object.keys(doCadastro).length > 0 ? 1 : 2);
      return;
    }
    if (erro.status === 409 || erro.status === 403 || erro.status === 422) {
      this.falha.set(corpo?.title ?? 'Não foi possível salvar.');
      return;
    }
    this.falha.set('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
  }
}

/** "2026-10-08" no fuso de São Paulo. */
function hojeEmSaoPaulo(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
}
