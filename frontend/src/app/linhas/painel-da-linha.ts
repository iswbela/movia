import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';

import { Relogio } from '../compartilhado/relogio';
import {
  ContratoDaOpcao,
  DadosDaLinha,
  FALHA_AO_SALVAR,
  Linha,
  LinhaGravada,
  LinhasService,
  dataDigitadaDaLinha,
  textoDaDataDaLinha,
} from './linha';

export interface DadosDoPainelDaLinha {
  /** Linha em edição; ausente em "Nova linha". */
  linha?: Linha;
}

type Campo = 'contrato' | 'codigo' | 'nome' | 'kmPorViagem' | 'duracaoMin' | 'valeDe' | 'valeAte';

const CAMPOS: Campo[] = [
  'contrato',
  'codigo',
  'nome',
  'kmPorViagem',
  'duracaoMin',
  'valeDe',
  'valeAte',
];

/**
 * Painel lateral "Nova linha" / "Editar a linha N" (014d, RN-1 a RN-3), no padrão do painel do ônibus. O
 * contrato só se escolhe na criação, entre os vigentes ou a iniciar. Valida na tela com as frases do
 * servidor, que valida tudo de novo (o código repetido e a vigência fora do contrato só depois de salvar,
 * quando o servidor responde com o campo). Em falha de rede, o painel continua aberto com o que foi digitado.
 */
@Component({
  selector: 'mv-painel-da-linha',
  imports: [ReactiveFormsModule],
  template: `
    <form class="painel" [formGroup]="form" (ngSubmit)="salvar()" novalidate>
      <header class="cabecalho">
        <h2 id="mv-titulo-painel">{{ titulo }}</h2>
        <button type="button" class="fechar" aria-label="Fechar" (click)="dialogo.close()">
          ×
        </button>
      </header>

      <div class="corpo">
        @if (edicao; as l) {
          <div class="campo">
            <span>Contrato</span>
            <span class="so-leitura-texto">{{ l.contrato }} — {{ l.cliente }}</span>
          </div>
        } @else {
          <label class="campo">
            Contrato
            <select
              formControlName="contrato"
              [attr.aria-invalid]="!!erroDe('contrato')"
              (change)="escolheuContrato($event)"
            >
              <option value="">Escolha o contrato</option>
              @for (c of contratos(); track c.id) {
                <option [value]="c.id">{{ c.numero }} — {{ c.cliente }}</option>
              }
            </select>
            @if (erroDe('contrato'); as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
            @if (falhaDasOpcoes()) {
              <span class="erro" role="alert">
                Não foi possível carregar os contratos.
                <button type="button" class="link-acao" (click)="carregarOpcoes()">
                  Tentar de novo
                </button>
              </span>
            }
          </label>
        }

        <div class="grade">
          <label class="campo">
            Código
            <input
              formControlName="codigo"
              maxlength="10"
              placeholder="Ex.: 403"
              [attr.aria-invalid]="!!erroDe('codigo')"
              (input)="digitou('codigo')"
            />
            @if (erroDe('codigo'); as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
          </label>
          <label class="campo">
            Km por viagem
            <input
              formControlName="kmPorViagem"
              inputmode="decimal"
              placeholder="Ex.: 38,5"
              [attr.aria-invalid]="!!erroDe('kmPorViagem')"
              (input)="digitou('kmPorViagem')"
            />
            @if (erroDe('kmPorViagem'); as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
          </label>
        </div>

        <label class="campo">
          Nome
          <input
            formControlName="nome"
            maxlength="120"
            placeholder="Ex.: Betim (Centro) → CD Atlas"
            [attr.aria-invalid]="!!erroDe('nome')"
            (input)="digitou('nome')"
          />
          @if (erroDe('nome'); as erro) {
            <span class="erro" role="alert">{{ erro }}</span>
          }
        </label>

        <label class="campo">
          Duração (minutos)
          <input
            formControlName="duracaoMin"
            inputmode="numeric"
            placeholder="Ex.: 50"
            [attr.aria-invalid]="!!erroDe('duracaoMin')"
            (input)="digitou('duracaoMin')"
          />
          @if (erroDe('duracaoMin'); as erro) {
            <span class="erro" role="alert">{{ erro }}</span>
          }
        </label>

        <div class="grade">
          <label class="campo">
            Vale de
            <input
              formControlName="valeDe"
              inputmode="numeric"
              placeholder="dd/mm/aaaa"
              [attr.aria-invalid]="!!erroDe('valeDe')"
              (input)="digitou('valeDe')"
            />
            @if (erroDe('valeDe'); as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
          </label>
          <label class="campo">
            Vale até
            <input
              formControlName="valeAte"
              inputmode="numeric"
              placeholder="Até o fim do contrato"
              [attr.aria-invalid]="!!erroDe('valeAte')"
              (input)="digitou('valeAte')"
            />
            @if (erroDe('valeAte'); as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
          </label>
        </div>
        <p class="texto-de-ajuda">
          A linha só gera viagens nesses dias, dentro da vigência do contrato. “Vale até” vazio
          acompanha o contrato.
        </p>
      </div>

      <footer class="rodape">
        <span class="aviso" role="status">{{ falha() }}</span>
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button type="submit" class="principal" [disabled]="salvando()">
          {{ edicao ? 'Salvar alterações' : 'Salvar linha' }}
        </button>
      </footer>
    </form>
  `,
  styleUrls: ['../frota/painel-do-onibus.scss', './paineis-da-linha.scss'],
})
export class PainelDaLinha implements OnInit {
  private readonly dados = inject<DadosDoPainelDaLinha>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<LinhaGravada>>(DialogRef);
  private readonly servico = inject(LinhasService);
  private readonly hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
  }).format(inject(Relogio).agora());

  protected readonly edicao = this.dados.linha;
  protected readonly titulo = this.edicao ? `Editar a linha ${this.edicao.codigo}` : 'Nova linha';
  protected readonly contratos = signal<ContratoDaOpcao[]>([]);
  protected readonly falhaDasOpcoes = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal('');
  private readonly erros = signal<Partial<Record<Campo, string>>>({});
  private readonly tentou = signal(false);
  private valeDeDigitado = !!this.edicao;

  protected readonly form = inject(NonNullableFormBuilder).group({
    contrato: this.edicao?.contratoId ?? '',
    codigo: this.edicao?.codigo ?? '',
    nome: this.edicao?.nome ?? '',
    kmPorViagem:
      this.edicao?.kmPorViagem == null ? '' : String(this.edicao.kmPorViagem).replace('.', ','),
    duracaoMin: this.edicao?.duracaoMin == null ? '' : String(this.edicao.duracaoMin),
    valeDe: this.edicao?.valeDe ? textoDaDataDaLinha(this.edicao.valeDe) : '',
    valeAte: this.edicao?.valeAte ? textoDaDataDaLinha(this.edicao.valeAte) : '',
  });

  ngOnInit(): void {
    if (!this.edicao) {
      this.carregarOpcoes();
    }
  }

  protected carregarOpcoes(): void {
    this.falhaDasOpcoes.set(false);
    this.servico.opcoes().subscribe({
      next: (o) => this.contratos.set(o.contratos),
      error: () => this.falhaDasOpcoes.set(true),
    });
  }

  /** "Vale de": hoje ou o início do contrato, o que for maior (RN-1), enquanto não for digitado. */
  protected escolheuContrato(evento: Event): void {
    this.digitou('contrato');
    const id = (evento.target as HTMLSelectElement).value;
    const c = this.contratos().find((x) => x.id === id);
    if (c && !this.valeDeDigitado) {
      const padrao = c.vigenciaInicio > this.hoje ? c.vigenciaInicio : this.hoje;
      this.form.controls.valeDe.setValue(textoDaDataDaLinha(padrao));
    }
  }

  protected digitou(campo: Campo): void {
    if (campo === 'valeDe') {
      this.valeDeDigitado = true;
    }
    if (this.erros()[campo]) {
      this.erros.set({ ...this.erros(), [campo]: undefined });
    }
    this.falha.set('');
  }

  protected erroDe(campo: Campo): string | undefined {
    return this.tentou() ? this.erros()[campo] : undefined;
  }

  protected salvar(): void {
    this.tentou.set(true);
    const v = this.form.getRawValue();
    const erros: Partial<Record<Campo, string>> = {};
    if (!this.edicao && !v.contrato) {
      erros.contrato = 'Escolha o contrato.';
    }
    const codigo = v.codigo.trim();
    if (!codigo) {
      erros.codigo = 'Informe o código da linha.';
    }
    if (!v.nome.trim()) {
      erros.nome = 'Informe o nome da linha.';
    }
    const km = numero(v.kmPorViagem);
    if (km == null || km < 0.1 || km > 9999.9 || !/^\d+([.,]\d)?$/.test(v.kmPorViagem.trim())) {
      erros.kmPorViagem = 'Informe o km por viagem, de 0,1 a 9.999,9.';
    }
    const duracao = /^\d+$/.test(v.duracaoMin.trim()) ? Number(v.duracaoMin) : null;
    if (duracao == null || duracao < 1 || duracao > 600) {
      erros.duracaoMin = 'Informe a duração, de 1 a 600 minutos.';
    }
    const valeDe = dataDigitadaDaLinha(v.valeDe);
    if (!valeDe) {
      erros.valeDe = 'Informe a data “Vale de” em dd/mm/aaaa.';
    }
    const valeAte = v.valeAte.trim() ? dataDigitadaDaLinha(v.valeAte) : null;
    if (v.valeAte.trim() && !valeAte) {
      erros.valeAte = 'Informe a data “Vale até” em dd/mm/aaaa, ou deixe vazio.';
    } else if (valeDe && valeAte && valeAte < valeDe) {
      erros.valeAte = '“Vale até” não pode ser antes de “Vale de”.';
    }
    this.erros.set(erros);
    if (CAMPOS.some((c) => erros[c])) {
      this.falha.set('Corrija os campos marcados para continuar.');
      return;
    }
    const dados: DadosDaLinha = {
      codigo,
      nome: v.nome.trim(),
      kmPorViagem: km,
      duracaoMin: duracao,
      valeDe,
      valeAte,
    };
    this.salvando.set(true);
    const pedido = this.edicao
      ? this.servico.editar(this.edicao.id, { ...dados, versao: this.edicao.versao ?? 0 })
      : this.servico.criar({ ...dados, contratoId: v.contrato });
    pedido.subscribe({
      next: (g) => this.dialogo.close(g),
      error: (e: HttpErrorResponse) => {
        this.salvando.set(false);
        const corpo = e.error as { title?: string; campo?: string } | null;
        if (e.status === 422 && corpo?.title) {
          const campo = corpo.campo as Campo | undefined;
          if (campo && CAMPOS.includes(campo)) {
            this.erros.set({ ...this.erros(), [campo]: corpo.title });
            this.falha.set('Corrija os campos marcados para continuar.');
            return;
          }
        }
        this.falha.set(
          e.status >= 400 && e.status < 500 && corpo?.title ? corpo.title : FALHA_AO_SALVAR,
        );
      },
    });
  }
}

/** "38,5" ou "38.5" vira 38.5; vazio ou inválido, nulo. */
function numero(texto: string): number | null {
  const limpo = texto.trim().replace(',', '.');
  if (!limpo || Number.isNaN(Number(limpo))) {
    return null;
  }
  return Number(limpo);
}
