import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, map } from 'rxjs';

import { Relogio } from '../compartilhado/relogio';
import { hojeEmSaoPaulo } from '../documentos/aba-documentos';
import { DocumentosService, LinhaDeDocumento, donoOnibus } from '../documentos/documento';
import { PassoDocumentos } from '../documentos/passo-documentos';
import { FotosDoOnibus } from './fotos-do-onibus';
import { PassoFotos } from './passo-fotos';
import { CHASSI_INVALIDO, RENAVAM_INVALIDO, chassiNormalizado, renavamNormalizado } from './crlv';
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

type Campo = 'prefixo' | 'placa' | 'modelo' | 'carroceria' | 'ano' | 'lugares' | 'km' | 'renavam' | 'chassi';

/** Campos do passo Dados: um erro neles volta o painel para o passo 1. */
const DO_PASSO_DADOS = ['prefixo', 'placa', 'tipo', 'modelo', 'carroceria', 'ano', 'lugares', 'km', 'kmAtual'];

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
 * Painel lateral "Novo ônibus" / "Editar o ônibus N" (design Cadastros-Onibus), com os passos
 * "1. Dados" (006) e "2. Documentos" (011c): RENAVAM, chassi e os documentos, gravados junto com o
 * cadastro, tudo ou nada. No Editar, o passo "3. Fotos" (054): frente, lateral e interior, também gravados juntos. Valida na tela com as mesmas mensagens do servidor, que valida tudo de novo.
 */
@Component({
  selector: 'mv-painel-do-onibus',
  imports: [ReactiveFormsModule, PassoDocumentos, PassoFotos],
  templateUrl: './painel-do-onibus.html',
  styleUrl: './painel-do-onibus.scss',
})
export class PainelDoOnibus {
  private readonly dados = inject<DadosDoPainel>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<ResultadoDoPainel>>(DialogRef);
  private readonly servico = inject(OnibusService);
  private readonly documentos = inject(DocumentosService);
  private readonly relogio = inject(Relogio);
  private readonly anoMaximo = this.relogio.anoAtual() + 1;
  protected readonly hoje = hojeEmSaoPaulo(this.relogio.agora());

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
    renavam: '',
    chassi: '',
  });

  /** Passo atual: "1. Dados", "2. Documentos" (011c, RN-7) ou, no Editar, "3. Fotos" (054, RN-2). */
  protected readonly passo = signal<1 | 2 | 3>(1);
  /** As fotos atuais do ônibus, para o passo Fotos (054); lidas da ficha quando o painel abre da lista. */
  protected readonly fotosAtuais = signal<FotosDoOnibus | null>(this.edicao?.ficha?.fotos ?? null);
  protected readonly estadoDasFotos = signal<'carregando' | 'pronto' | 'erro'>(
    this.edicao?.ficha ? 'pronto' : 'carregando',
  );
  protected readonly errosDasFotos = signal<Record<string, string>>({});
  private readonly passoFotos = viewChild(PassoFotos);
  protected readonly linhasDosDocumentos = signal<LinhaDeDocumento[] | null>(null);
  protected readonly estadoDosDocumentos = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly errosDosDocumentos = signal<Record<string, string>>({});
  protected readonly avisoDeDataPassada = donoOnibus('', this.edicao?.prefixo ?? '').avisoDeDataPassada;
  private readonly passoDocumentos = viewChild(PassoDocumentos);

  /** RENAVAM e chassi já informados aparecem mascarados, só para leitura, até "Trocar" (011c, RN-8). */
  protected readonly renavamAtual = this.edicao?.renavamMascarado ?? null;
  protected readonly chassiAtual = this.edicao?.chassiMascarado ?? null;
  protected readonly trocando = signal<{ renavam: boolean; chassi: boolean }>({ renavam: false, chassi: false });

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
    if ((v.renavam ?? '').trim() && !renavamNormalizado(v.renavam ?? '')) {
      erros.renavam = RENAVAM_INVALIDO;
    }
    if ((v.chassi ?? '').trim() && !chassiNormalizado(v.chassi ?? '')) {
      erros.chassi = CHASSI_INVALIDO;
    }
    return erros;
  });

  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);
  /** Enquanto o passo Dados tem erro, o "Continuar" fica cinza (037c, RN-9). */
  protected readonly temErroNosDados = computed(() =>
    Object.keys(this.erros()).some((c) => DO_PASSO_DADOS.includes(c)),
  );

  /** "3 documentos sem data — pode completar depois.", contando só os obrigatórios (011c, RN-8). */
  protected readonly dicaDosDocumentos = computed(() => {
    const n = this.passoDocumentos()?.semData() ?? 0;
    if (n === 0) {
      return null;
    }
    return `${n} ${n === 1 ? 'documento' : 'documentos'} sem data — pode completar depois.`;
  });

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

  /** "Trocar" esvazia o campo para o valor novo; "Manter o atual" volta à máscara. */
  protected trocar(campo: 'renavam' | 'chassi', trocar: boolean): void {
    this.trocando.set({ ...this.trocando(), [campo]: trocar });
    if (!trocar) {
      this.form.controls[campo].setValue('');
      this.digitou(campo);
    }
  }

  /** Os passos Documentos e Fotos só abrem com os dados válidos (011c, RN-7); Fotos só no Editar (054, RN-2). */
  protected irPara(passo: 1 | 2 | 3): void {
    if (passo === 1) {
      this.passo.set(1);
      return;
    }
    if (passo === 3 && !this.edicao) {
      return;
    }
    this.tentouSalvar.set(true);
    if (this.temErroNosDados()) {
      return;
    }
    this.tentouSalvar.set(false);
    this.passo.set(passo);
    if (passo === 2 && !this.linhasDosDocumentos()) {
      this.carregarDocumentos();
    }
    if (passo === 3 && this.estadoDasFotos() !== 'pronto') {
      this.carregarFotos();
    }
  }

  /** As fotos atuais, pela ficha, quando o painel abriu sem ela (054). */
  protected carregarFotos(): void {
    const edicao = this.edicao;
    if (!edicao) {
      return;
    }
    this.estadoDasFotos.set('carregando');
    this.servico.buscar(edicao.id).subscribe({
      next: (o) => {
        this.fotosAtuais.set(o.ficha?.fotos ?? null);
        this.estadoDasFotos.set('pronto');
      },
      error: () => this.estadoDasFotos.set('erro'),
    });
  }

  protected carregarDocumentos(): void {
    this.estadoDosDocumentos.set('carregando');
    const edicao = this.edicao;
    const pedido: Observable<LinhaDeDocumento[]> = edicao
      ? this.documentos.listar(donoOnibus(edicao.id, edicao.prefixo)).pipe(map((a) => a.linhas))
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
      if (this.temErroNosDados()) {
        this.passo.set(1);
      }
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
    const crlv = {
      renavam: v.renavam.trim() ? renavamNormalizado(v.renavam) : null,
      chassi: v.chassi.trim() ? chassiNormalizado(v.chassi) : null,
    };
    const { linhas, arquivos } = passo ? passo.paraEnviar() : { linhas: [], arquivos: [] };
    const fotos = this.passoFotos()?.paraEnviar() ?? { arquivos: [], excluidas: [] };
    this.salvando.set(true);
    this.falha.set(null);
    const edicao = this.edicao;
    if (edicao) {
      this.servico
        .editarComDocumentos(edicao.id, edicao.versao ?? 0, dados, crlv, linhas, arquivos, fotos)
        .subscribe({
          next: (r) => this.dialogo.close({ tipo: 'editado', mudancas: r.mudancas, onibus: r.onibus }),
          error: (e: HttpErrorResponse) => this.recusado(e),
        });
    } else {
      this.servico.cadastrarComDocumentos(dados, crlv, linhas, arquivos).subscribe({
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
      const doCadastro: Record<string, string> = {};
      const dosDocumentos: Record<string, string> = {};
      const dasFotos: Record<string, string> = {};
      for (const [campo, mensagem] of Object.entries(resto)) {
        const destino = campo.startsWith('documentos.')
          ? dosDocumentos
          : campo.startsWith('fotos.')
            ? dasFotos
            : doCadastro;
        destino[campo] = mensagem;
      }
      this.errosDoServidor.set({ ...doCadastro, ...(kmAtual ? { km: kmAtual } : {}) } as Partial<Record<Campo, string>>);
      this.errosDosDocumentos.set(dosDocumentos);
      this.errosDasFotos.set(dasFotos);
      // O painel mostra o passo em que está o erro (011c, RN-11; 054).
      const noPassoDados = kmAtual || Object.keys(doCadastro).some((c) => DO_PASSO_DADOS.includes(c));
      const soNasFotos = Object.keys(dosDocumentos).length === 0 && Object.keys(dasFotos).length > 0;
      this.passo.set(noPassoDados ? 1 : soNasFotos ? 3 : 2);
      return;
    }
    // 503: o storage fora do ar, com a mensagem do servidor (054, RN-4); nada foi gravado.
    if (erro.status === 409 || erro.status === 403 || erro.status === 422 || erro.status === 503) {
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
