import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { filter } from 'rxjs';

import {
  Cliente,
  ContratosService,
  DadosDoCliente,
  cnpjValido,
  formatarCnpj,
  formatarTelefone,
} from './contrato';

export interface DadosDoPainelDoCliente {
  /** Cliente em edição; ausente no "Novo cliente". */
  cliente?: Cliente;
  /** Todos os clientes da empresa, inclusive os desativados: aviso de nome e CNPJ repetidos. */
  clientes: Cliente[];
  /** O cliente não tem contrato Vigente nem A iniciar (014c RN-6): o painel mostra "Desativar". */
  podeDesativar?: boolean;
}

export type ResultadoDoPainelDoCliente =
  | { tipo: 'cadastrado'; cliente: Cliente; novoContrato: boolean }
  | { tipo: 'editado'; cliente: Cliente; mudancas: number }
  | { tipo: 'desativar' };

type Campo =
  | 'nome'
  | 'cnpj'
  | 'cidade'
  | 'contatoNome'
  | 'contatoCargo'
  | 'contatoTelefone'
  | 'contatoEmail';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const CIDADE_UF = /^[^/]*\S\s*\/\s*[A-Za-z]{2}$/;
export const SEM_CONEXAO = 'Não foi possível salvar agora. Verifique sua conexão e tente de novo.';

/**
 * Painel lateral "Novo cliente" / "Editar cliente" (014c RN-3 a RN-5), no padrão do painel do ônibus:
 * fecha com Esc e "Cancelar", pergunta "Descartar as alterações?" se algo foi digitado, manda uma
 * requisição só e, sem rede, continua aberto com os dados. Valida na tela com as mesmas mensagens do
 * servidor, que valida tudo de novo.
 */
@Component({
  selector: 'mv-painel-do-cliente',
  imports: [ReactiveFormsModule],
  template: `
    <form class="painel" [formGroup]="form" (ngSubmit)="salvar()" novalidate>
      <header class="cabecalho">
        <h2 id="mv-titulo-painel">{{ titulo }}</h2>
        <button type="button" class="fechar" aria-label="Fechar" (click)="cancelar()">×</button>
      </header>

      @if (cadastrado(); as c) {
        <div class="corpo">
          <p class="sucesso" role="status">Cliente {{ c.nome }} cadastrado.</p>
          <div class="acoes-do-sucesso">
            <button type="button" class="principal" (click)="fecharCadastrado(true)">
              Cadastrar um contrato para este cliente
            </button>
            <button type="button" class="secundario" (click)="fecharCadastrado(false)">Fechar</button>
          </div>
        </div>
      } @else {
        <div class="corpo">
          <label class="campo">
            Nome
            <input
              formControlName="nome"
              maxlength="120"
              placeholder="Ex.: Cerâmica Horizonte"
              [attr.aria-invalid]="!!erroDe('nome')"
              (blur)="tocou('nome')"
              (input)="digitou('nome')"
            />
            @if (erroDe('nome'); as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
          </label>
          <div class="grade">
            <label class="campo">
              CNPJ
              <input
                formControlName="cnpj"
                inputmode="numeric"
                placeholder="00.000.000/0000-00"
                [attr.aria-invalid]="!!erroDe('cnpj')"
                (blur)="formatarOCnpj()"
                (input)="digitou('cnpj')"
              />
              @if (erroDe('cnpj'); as erro) {
                <span class="erro" role="alert">{{ erro }}</span>
              }
            </label>
            <label class="campo">
              Cidade
              <input
                formControlName="cidade"
                maxlength="80"
                placeholder="Ex.: Itabirito/MG"
                [attr.aria-invalid]="!!erroDe('cidade')"
                (blur)="tocou('cidade')"
                (input)="digitou('cidade')"
              />
              @if (erroDe('cidade'); as erro) {
                <span class="erro" role="alert">{{ erro }}</span>
              }
            </label>
          </div>

          <fieldset class="crlv">
            <legend>Contato a avisar</legend>
            <div class="grade">
              <label class="campo">
                Nome do contato
                <input
                  formControlName="contatoNome"
                  maxlength="120"
                  [attr.aria-invalid]="!!erroDe('contatoNome')"
                  (blur)="tocou('contatoNome')"
                  (input)="digitou('contatoNome')"
                />
                @if (erroDe('contatoNome'); as erro) {
                  <span class="erro" role="alert">{{ erro }}</span>
                }
              </label>
              <label class="campo">
                Cargo
                <input
                  formControlName="contatoCargo"
                  maxlength="80"
                  (blur)="tocou('contatoCargo')"
                  (input)="digitou('contatoCargo')"
                />
              </label>
              <label class="campo">
                Telefone
                <input
                  formControlName="contatoTelefone"
                  inputmode="tel"
                  placeholder="(31) 90000-0101"
                  [attr.aria-invalid]="!!erroDe('contatoTelefone')"
                  (blur)="formatarOTelefone()"
                  (input)="digitou('contatoTelefone')"
                />
                @if (erroDe('contatoTelefone'); as erro) {
                  <span class="erro" role="alert">{{ erro }}</span>
                }
              </label>
              <label class="campo">
                E-mail
                <input
                  formControlName="contatoEmail"
                  type="email"
                  maxlength="120"
                  [attr.aria-invalid]="!!erroDe('contatoEmail')"
                  (blur)="tocou('contatoEmail')"
                  (input)="digitou('contatoEmail')"
                />
                @if (erroDe('contatoEmail'); as erro) {
                  <span class="erro" role="alert">{{ erro }}</span>
                }
              </label>
            </div>
          </fieldset>

          @if (edicao && dados.podeDesativar) {
            <button type="button" class="link" (click)="pedirDesativar()">Desativar cliente</button>
          }
        </div>

        <footer class="rodape">
          @if (perguntandoDescartar()) {
            <span class="aviso" role="alert">Descartar as alterações?</span>
            <button type="button" class="secundario" (click)="perguntandoDescartar.set(false)">
              Continuar editando
            </button>
            <button type="button" class="principal" (click)="dialogo.close()">Descartar</button>
          } @else {
            <span class="aviso" role="status">
              @if (falha(); as mensagem) {
                {{ mensagem }}
              } @else if (tentouSalvar() && temErro()) {
                Corrija os campos marcados para continuar.
              }
            </span>
            <button type="button" class="secundario" (click)="cancelar()">Cancelar</button>
            <button type="submit" class="principal" [disabled]="salvando()" [attr.aria-busy]="salvando()">
              @if (salvando()) {
                Salvando…
              } @else {
                {{ edicao ? 'Salvar alterações' : 'Salvar cliente' }}
              }
            </button>
          }
        </footer>
      }
    </form>
  `,
  styleUrls: ['../frota/painel-do-onibus.scss', './paineis.scss'],
})
export class PainelDoCliente {
  protected readonly dados = inject<DadosDoPainelDoCliente>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<ResultadoDoPainelDoCliente>>(DialogRef);
  private readonly servico = inject(ContratosService);

  protected readonly edicao = this.dados.cliente;
  protected readonly titulo = this.edicao ? `Editar cliente ${this.edicao.nome}` : 'Novo cliente';

  protected readonly form = inject(NonNullableFormBuilder).group({
    nome: this.edicao?.nome ?? '',
    cnpj: this.edicao?.cnpj ?? '',
    cidade: this.edicao?.cidade ?? '',
    contatoNome: this.edicao?.contatoNome ?? '',
    contatoCargo: this.edicao?.contatoCargo ?? '',
    contatoTelefone: this.edicao?.contatoTelefone ?? '',
    contatoEmail: this.edicao?.contatoEmail ?? '',
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  protected readonly tentouSalvar = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly errosDoServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly perguntandoDescartar = signal(false);
  protected readonly cadastrado = signal<Cliente | null>(null);

  private readonly erros = computed<Partial<Record<Campo, string>>>(() => {
    const v = { ...this.form.getRawValue(), ...this.valores() };
    const erros: Partial<Record<Campo, string>> = {};
    const proprio = this.edicao?.id;
    const outros = this.dados.clientes.filter((c) => c.id !== proprio);
    const nome = (v.nome ?? '').trim();
    if (!nome) {
      erros.nome = 'Informe o nome do cliente.';
    } else if (outros.some((c) => c.nome.trim().toLowerCase() === nome.toLowerCase())) {
      erros.nome = 'Já existe um cliente com este nome.';
    }
    const cnpj = (v.cnpj ?? '').trim();
    if (cnpj) {
      const digitos = cnpj.replace(/\D/g, '');
      const dono = outros.find((c) => c.cnpj && c.cnpj.replace(/\D/g, '') === digitos);
      const igualAoGravado = this.edicao?.cnpj?.replace(/\D/g, '') === digitos;
      if (dono && digitos.length === 14) {
        erros.cnpj = `Este CNPJ já está no cliente ${dono.nome}.`;
      } else if (!igualAoGravado && !cnpjValido(cnpj)) {
        erros.cnpj = 'CNPJ inválido. Confira os números.';
      }
    }
    const cidade = (v.cidade ?? '').trim();
    if (cidade && cidade !== this.edicao?.cidade && !CIDADE_UF.test(cidade)) {
      erros.cidade = 'Use o formato Cidade/UF, ex.: Itabirito/MG.';
    }
    const contato = (v.contatoNome ?? '').trim();
    const cargo = (v.contatoCargo ?? '').trim();
    const telefone = (v.contatoTelefone ?? '').trim();
    const email = (v.contatoEmail ?? '').trim();
    if (telefone && telefone !== this.edicao?.contatoTelefone && !formatarTelefone(telefone)) {
      erros.contatoTelefone = 'Informe o DDD e o número, ex.: (31) 90000-0101.';
    }
    if (email && email !== this.edicao?.contatoEmail && !EMAIL.test(email)) {
      erros.contatoEmail = 'Informe um e-mail válido.';
    }
    if (contato && !telefone && !email) {
      erros.contatoTelefone = 'Informe o telefone ou o e-mail do contato.';
    }
    if (!contato && (cargo || telefone || email)) {
      erros.contatoNome = 'Informe o nome do contato.';
    }
    return erros;
  });

  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);

  constructor() {
    // Esc e o clique fora passam pelo "Descartar as alterações?" (RN-3).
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
    this.perguntandoDescartar.set(false);
  }

  protected formatarOCnpj(): void {
    const c = this.form.controls.cnpj;
    if (c.value.trim()) {
      c.setValue(formatarCnpj(c.value));
    }
    this.tocou('cnpj');
  }

  protected formatarOTelefone(): void {
    const c = this.form.controls.contatoTelefone;
    const formatado = formatarTelefone(c.value);
    if (formatado) {
      c.setValue(formatado);
    }
    this.tocou('contatoTelefone');
  }

  protected cancelar(): void {
    if (this.cadastrado()) {
      this.fecharCadastrado(false);
      return;
    }
    if (this.form.dirty && !this.perguntandoDescartar()) {
      this.perguntandoDescartar.set(true);
      return;
    }
    this.dialogo.close();
  }

  protected pedirDesativar(): void {
    this.dialogo.close({ tipo: 'desativar' });
  }

  protected fecharCadastrado(novoContrato: boolean): void {
    const cliente = this.cadastrado();
    if (cliente) {
      this.dialogo.close({ tipo: 'cadastrado', cliente, novoContrato });
    }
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
    const texto = (s: string) => s.trim() || null;
    const dados: DadosDoCliente = {
      versao: this.edicao?.versao,
      nome: v.nome.trim(),
      cnpj: v.cnpj.trim() ? formatarCnpj(v.cnpj) : null,
      cidade: texto(v.cidade),
      contatoNome: texto(v.contatoNome),
      contatoCargo: texto(v.contatoCargo),
      contatoTelefone: v.contatoTelefone.trim() ? (formatarTelefone(v.contatoTelefone) ?? v.contatoTelefone.trim()) : null,
      contatoEmail: texto(v.contatoEmail),
    };
    this.salvando.set(true);
    this.falha.set(null);
    const edicao = this.edicao;
    if (edicao) {
      this.servico.editarCliente(edicao.id, dados).subscribe({
        next: (r) => this.dialogo.close({ tipo: 'editado', cliente: r.cliente, mudancas: r.mudancas }),
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
    } else {
      this.servico.cadastrarCliente(dados).subscribe({
        next: (cliente) => {
          this.salvando.set(false);
          this.cadastrado.set(cliente);
        },
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
    }
  }

  private recusado(erro: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = erro.error as { title?: string; erros?: Record<string, string> } | null;
    if (erro.status === 422 && corpo?.erros) {
      this.errosDoServidor.set(corpo.erros as Partial<Record<Campo, string>>);
      return;
    }
    if (erro.status === 409 || erro.status === 403 || erro.status === 404 || erro.status === 422) {
      this.falha.set(corpo?.title ?? 'Não foi possível salvar.');
      return;
    }
    this.falha.set(SEM_CONEXAO);
  }
}
