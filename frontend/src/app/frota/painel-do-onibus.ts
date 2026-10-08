import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';

import { Relogio } from '../compartilhado/relogio';
import { DadosDoOnibus, Onibus, OnibusService, TipoDeVeiculo } from './onibus';

export interface DadosDoPainel {
  /** Ônibus em edição; ausente no "Novo ônibus". */
  onibus?: Onibus;
  /** Frota da empresa, inclusive desativados: sugestão de prefixo e aviso de duplicidade. */
  frota: Onibus[];
}

export type ResultadoDoPainel =
  | { tipo: 'cadastrado'; onibus: Onibus }
  | { tipo: 'editado'; mudancas: number; onibus: Onibus };

type Campo = 'prefixo' | 'placa' | 'modelo' | 'carroceria' | 'ano' | 'lugares' | 'km';

const PREFIXO = /^[A-Z0-9-]{1,10}$/;
const PLACA = /^[A-Z]{3}[0-9]([0-9]{3}|[A-Z][0-9]{2})$/;
const SO_NUMEROS = /^\d+$/;

/** Mesma normalização do servidor: prefixo em maiúsculas; placa sem espaço nem hífen. */
export function normalizarPrefixo(prefixo: string): string {
  return prefixo.trim().toUpperCase();
}

export function normalizarPlaca(placa: string): string {
  return placa.replace(/[\s-]/g, '').toUpperCase();
}

/** Maior prefixo + 1, quando todos são só números (inclusive os desativados); senão, vazio. */
export function sugerirPrefixo(frota: Onibus[]): string {
  if (frota.length === 0 || !frota.every((o) => SO_NUMEROS.test(o.prefixo))) {
    return '';
  }
  return String(Math.max(...frota.map((o) => Number(o.prefixo))) + 1);
}

/**
 * Painel lateral "Novo ônibus" / "Editar o ônibus N" (design Cadastros-Onibus, passo Dados).
 * Valida na tela com as mesmas mensagens do servidor, que valida tudo de novo.
 */
@Component({
  selector: 'mv-painel-do-onibus',
  imports: [ReactiveFormsModule],
  templateUrl: './painel-do-onibus.html',
  styleUrl: './painel-do-onibus.scss',
})
export class PainelDoOnibus {
  private readonly dados = inject<DadosDoPainel>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<ResultadoDoPainel>>(DialogRef);
  private readonly servico = inject(OnibusService);
  private readonly anoMaximo = inject(Relogio).anoAtual() + 1;

  protected readonly edicao = this.dados.onibus;
  protected readonly titulo = this.edicao ? `Editar o ônibus ${this.edicao.prefixo}` : 'Novo ônibus';
  protected readonly tipos: { valor: TipoDeVeiculo; rotulo: string }[] = [
    { valor: 'onibus', rotulo: 'Ônibus' },
    { valor: 'micro', rotulo: 'Micro' },
    { valor: 'van', rotulo: 'Van' },
  ];

  protected readonly form = inject(NonNullableFormBuilder).group({
    prefixo: this.edicao?.prefixo ?? sugerirPrefixo(this.dados.frota),
    placa: this.edicao?.placa ?? '',
    tipo: (this.edicao?.tipo ?? 'onibus') as TipoDeVeiculo,
    modelo: this.edicao?.modelo ?? '',
    carroceria: this.edicao?.carroceria ?? '',
    ano: this.edicao ? String(this.edicao.ano) : '',
    lugares: this.edicao ? String(this.edicao.lugares) : '',
    km: this.edicao?.kmAtual != null ? String(this.edicao.kmAtual) : '',
    arCondicionado: this.edicao?.arCondicionado ?? true,
    acessibilidade: this.edicao?.acessibilidade ?? false,
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  protected readonly tentouSalvar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly errosDoServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly falha = signal<string | null>(null);

  private readonly erros = computed<Partial<Record<Campo, string>>>(() => {
    const v = { ...this.form.getRawValue(), ...this.valores() };
    const erros: Partial<Record<Campo, string>> = {};
    const prefixo = normalizarPrefixo(v.prefixo ?? '');
    const placa = normalizarPlaca(v.placa ?? '');
    const proprio = this.edicao?.id;
    if (!this.edicao) {
      const igual = this.dados.frota.find((o) => o.prefixo.toUpperCase() === prefixo);
      if (!prefixo) {
        erros.prefixo = 'Informe o prefixo';
      } else if (!PREFIXO.test(prefixo)) {
        erros.prefixo = 'Use letras, números ou hífen (até 10)';
      } else if (igual) {
        erros.prefixo = `Já existe o ônibus ${igual.prefixo}${igual.ativo ? '' : ' (desativado)'}. Use outro prefixo.`;
      }
    }
    const comAPlaca = this.dados.frota.find((o) => o.placa === placa && o.id !== proprio);
    if (!placa) {
      erros.placa = 'Informe a placa';
    } else if (!PLACA.test(placa)) {
      erros.placa = 'Placa no formato ABC1D23';
    } else if (comAPlaca) {
      erros.placa = `Essa placa já é do ônibus ${comAPlaca.prefixo}${comAPlaca.ativo ? '' : ' (desativado)'}.`;
    }
    if (!(v.modelo ?? '').trim()) {
      erros.modelo = 'Informe o modelo';
    } else if ((v.modelo ?? '').trim().length > 80) {
      erros.modelo = 'Use até 80 caracteres';
    }
    if ((v.carroceria ?? '').trim().length > 80) {
      erros.carroceria = 'Use até 80 caracteres';
    }
    const ano = inteiro(v.ano ?? '');
    if ((v.ano ?? '').trim() === '') {
      erros.ano = 'Informe o ano';
    } else if (ano === null || ano < 1995 || ano > this.anoMaximo) {
      erros.ano = `Ano entre 1995 e ${this.anoMaximo}`;
    }
    const lugares = inteiro(v.lugares ?? '');
    if ((v.lugares ?? '').trim() === '') {
      erros.lugares = 'Informe os lugares';
    } else if (lugares === null || lugares < 8 || lugares > 60) {
      erros.lugares = 'Entre 8 e 60 lugares';
    }
    const km = (v.km ?? '').trim();
    const kmNumero = inteiro(km.replace(/\./g, ''));
    if (km !== '' && (kmNumero === null || kmNumero < 0 || kmNumero > 9_999_999)) {
      erros.km = 'Km entre 0 e 9.999.999';
    }
    return erros;
  });

  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);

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

  protected escolherTipo(tipo: TipoDeVeiculo): void {
    this.form.controls.tipo.setValue(tipo);
  }

  protected escolher(campo: 'arCondicionado' | 'acessibilidade', valor: boolean): void {
    this.form.controls[campo].setValue(valor);
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  protected salvar(): void {
    if (this.salvando()) {
      return;
    }
    this.tentouSalvar.set(true);
    if (this.temErro()) {
      return;
    }
    const v = this.form.getRawValue();
    const dados: DadosDoOnibus = {
      prefixo: normalizarPrefixo(v.prefixo),
      placa: normalizarPlaca(v.placa),
      tipo: v.tipo,
      modelo: v.modelo.trim(),
      carroceria: v.carroceria.trim() || null,
      ano: inteiro(v.ano),
      lugares: inteiro(v.lugares),
      kmAtual: v.km.trim() === '' ? null : inteiro(v.km.replace(/\./g, '')),
      arCondicionado: v.arCondicionado,
      acessibilidade: v.acessibilidade,
    };
    this.salvando.set(true);
    this.falha.set(null);
    const edicao = this.edicao;
    if (edicao) {
      this.servico.editar(edicao.id, edicao.versao ?? 0, dados).subscribe({
        next: (r) => this.dialogo.close({ tipo: 'editado', mudancas: r.mudancas, onibus: r.onibus }),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
    } else {
      this.servico.cadastrar(dados).subscribe({
        next: (onibus) => this.dialogo.close({ tipo: 'cadastrado', onibus }),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
    }
  }

  private recusado(erro: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = erro.error as { title?: string; erros?: Record<string, string> } | null;
    if (erro.status === 422 && corpo?.erros) {
      const { kmAtual, ...resto } = corpo.erros;
      this.errosDoServidor.set({ ...resto, ...(kmAtual ? { km: kmAtual } : {}) } as Partial<Record<Campo, string>>);
      return;
    }
    if (erro.status === 409 || erro.status === 403 || erro.status === 422) {
      this.falha.set(corpo?.title ?? 'Não foi possível salvar.');
      return;
    }
    this.falha.set('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
  }
}

function inteiro(texto: string): number | null {
  const limpo = texto.trim();
  return /^-?\d+$/.test(limpo) ? Number(limpo) : null;
}
