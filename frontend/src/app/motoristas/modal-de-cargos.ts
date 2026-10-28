import { DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';

import { normalizar } from '../compartilhado/texto';
import { CargoDaLista, MotoristasService } from './motorista';

/** O que está aberto no modal: nada, o "Novo cargo", o renomear ou a confirmação de excluir de um cargo. */
type Edicao =
  | { tipo: 'nenhuma' }
  | { tipo: 'novo' }
  | { tipo: 'renomear'; cargo: CargoDaLista }
  | { tipo: 'excluir'; cargo: CargoDaLista };

/**
 * Modal "Cargos" da lista de operadores (051a, RN-4), no padrão dos modais do cadastro (013b): os cargos
 * padrão primeiro, com o selo "Padrão" e sem ações; depois os do cliente, cada um com "Renomear" e
 * "Excluir" (com confirmação). "Novo cargo" no rodapé. O nome é conferido aqui com as mesmas mensagens do
 * servidor, que confere de novo. Fecha devolvendo se algum cargo mudou, para a lista recarregar.
 */
@Component({
  selector: 'mv-modal-de-cargos',
  template: `
    <div class="modal" role="document">
      <header class="topo">
        <h2 id="mv-titulo-cargos">Cargos</h2>
        <button type="button" class="fechar" aria-label="Fechar" (click)="fechar()">×</button>
      </header>
      <p class="sub">
        O cargo é o que a pessoa faz na empresa. Motorista e Mecânico vêm em todo cliente e não mudam.
      </p>

      @switch (estado()) {
        @case ('carregando') {
          <p class="estado" aria-busy="true">Carregando os cargos…</p>
        }
        @case ('erro') {
          <p class="estado" role="alert">
            Não foi possível carregar os cargos. Verifique sua conexão e tente de novo.
            <button type="button" class="link" (click)="carregar()">Tentar de novo</button>
          </p>
        }
        @default {
          <ul class="lista" aria-label="Cargos do cliente">
            @for (c of cargos(); track c.id) {
              <li class="cargo">
                @if (emRenomear(c)) {
                  <form class="formulario" (submit)="$event.preventDefault(); salvar()">
                    <label class="campo">
                      <span class="mv-somente-leitor">Novo nome de {{ c.nome }}</span>
                      <input
                        [value]="nome()"
                        maxlength="60"
                        [attr.aria-invalid]="!!erro()"
                        (input)="digitou($event)"
                      />
                    </label>
                    <button type="button" class="secundario" (click)="cancelar()">Cancelar</button>
                    <button type="submit" class="principal" [disabled]="enviando()">
                      {{ enviando() ? 'Salvando…' : 'Salvar' }}
                    </button>
                    @if (erro(); as mensagem) {
                      <span class="erro" role="alert">{{ mensagem }}</span>
                    }
                  </form>
                } @else {
                  <div class="nome">
                    <b>{{ c.nome }}</b>
                    @if (c.padrao) {
                      <span class="selo">Padrão</span>
                    }
                    <span class="ativos">{{ ativos(c.ativos) }}</span>
                  </div>
                  @if (!c.padrao) {
                    <div class="acoes-do-cargo">
                      <button type="button" class="contorno" (click)="renomear(c)">Renomear</button>
                      <button type="button" class="contorno" (click)="pedirExclusao(c)">Excluir</button>
                    </div>
                  }
                  @if (emExcluir(c)) {
                    <div class="confirmar" role="alertdialog" aria-label="Confirmar a exclusão">
                      <p>Excluir o cargo {{ c.nome }}? Ele sai da lista e da escolha, e fica no histórico.</p>
                      @if (erro(); as mensagem) {
                        <p class="erro" role="alert">{{ mensagem }}</p>
                      }
                      <div class="botoes">
                        <button type="button" class="secundario" (click)="cancelar()">Cancelar</button>
                        <button
                          type="button"
                          class="principal"
                          [disabled]="enviando()"
                          (click)="excluir(c)"
                        >
                          {{ enviando() ? 'Excluindo…' : 'Excluir' }}
                        </button>
                      </div>
                    </div>
                  }
                }
              </li>
            }
          </ul>

          @if (edicao().tipo === 'novo') {
            <form class="formulario novo" (submit)="$event.preventDefault(); salvar()">
              <label class="campo">
                Nome do cargo
                <input
                  [value]="nome()"
                  maxlength="60"
                  placeholder="Ex.: Manobrista"
                  [attr.aria-invalid]="!!erro()"
                  (input)="digitou($event)"
                />
              </label>
              <button type="button" class="secundario" (click)="cancelar()">Cancelar</button>
              <button type="submit" class="principal" [disabled]="enviando()">
                {{ enviando() ? 'Salvando…' : 'Criar cargo' }}
              </button>
              @if (erro(); as mensagem) {
                <span class="erro" role="alert">{{ mensagem }}</span>
              }
            </form>
          }
        }
      }

      <footer class="rodape">
        @if (estado() === 'pronto' && edicao().tipo !== 'novo') {
          <button type="button" class="contorno" (click)="novo()">+ Novo cargo</button>
        }
        <button type="button" class="secundario" (click)="fechar()">Fechar</button>
      </footer>
    </div>
  `,
  styles: `
    .modal {
      width: min(620px, calc(100vw - 32px));
      max-height: calc(100vh - 48px);
      overflow: auto;
      padding: 28px 30px;
      background: var(--mv-cor-branco);
      border-radius: 22px;
      box-shadow: 0 24px 64px rgba(20, 24, 40, 0.2);
    }
    .topo {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    h2 {
      margin: 0;
      font: 600 22px/1.25 var(--mv-fonte);
      letter-spacing: -0.01em;
      color: var(--mv-lista-texto);
    }
    .fechar {
      width: 36px;
      height: 36px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: var(--mv-lista-secundario);
      font: 400 24px/1 var(--mv-fonte);
      cursor: pointer;
    }
    .fechar:hover {
      background: var(--mv-lista-botao-hover);
    }
    .sub,
    .estado {
      margin: 6px 0 0;
      font: 400 15px/1.55 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    .estado {
      margin-top: 18px;
    }
    .lista {
      margin: 18px 0 0;
      padding: 0;
      list-style: none;
    }
    .cargo {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px 14px;
      padding: 12px 0;
      border-top: 1px solid var(--mv-lista-divisor);
    }
    .cargo:last-child {
      border-bottom: 1px solid var(--mv-lista-divisor);
    }
    .nome {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 6px 10px;
      font: 400 15px/1.4 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .nome b {
      font-weight: 600;
    }
    .selo {
      padding: 2px 10px;
      border-radius: 999px;
      background: var(--mv-lista-chip-neutro);
      color: var(--mv-lista-secundario);
      font: 600 14px/1.4 var(--mv-fonte);
    }
    .ativos {
      font: 400 14px/1.4 var(--mv-fonte);
      color: var(--mv-lista-apoio);
    }
    .acoes-do-cargo,
    .botoes {
      display: flex;
      gap: 8px;
    }
    .confirmar {
      flex-basis: 100%;
      padding: 14px 16px;
      border-radius: 14px;
      background: var(--mv-cor-marca-suave);
    }
    .confirmar p {
      margin: 0 0 10px;
      font: 400 15px/1.5 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    .confirmar .botoes {
      justify-content: flex-end;
    }
    .formulario {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px 10px;
      flex: 1;
    }
    .formulario.novo {
      margin-top: 16px;
    }
    .campo {
      display: flex;
      flex: 1 1 220px;
      flex-direction: column;
      gap: 6px;
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-lista-secundario);
    }
    input {
      padding: 10px 12px;
      border: 1px solid var(--mv-lista-borda-caixa);
      border-radius: 10px;
      font: 400 15px/1.3 var(--mv-fonte);
      color: var(--mv-lista-texto);
    }
    input[aria-invalid='true'] {
      border-color: var(--mv-aviso-campo);
    }
    .erro {
      flex-basis: 100%;
      margin: 0;
      font: 600 14px/1.3 var(--mv-fonte);
      color: var(--mv-aviso-campo);
    }
    .confirmar .erro {
      margin-bottom: 10px;
    }
    .rodape {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      flex-wrap: wrap;
      margin-top: 22px;
    }
    .secundario,
    .principal,
    .contorno {
      padding: 10px 18px;
      border: 0;
      border-radius: 10px;
      font: 600 14px/1.2 var(--mv-fonte);
      white-space: nowrap;
      cursor: pointer;
    }
    .secundario {
      background: var(--mv-lista-divisor);
      color: var(--mv-lista-texto);
    }
    .principal {
      background: var(--mv-cor-marca);
      color: var(--mv-cor-branco);
    }
    .principal:hover {
      background: var(--mv-cor-marca-hover);
    }
    .principal:disabled {
      background: var(--mv-cor-marca-desabilitada);
      cursor: not-allowed;
    }
    .contorno {
      background: var(--mv-cor-branco);
      box-shadow: inset 0 0 0 1px var(--mv-lista-borda-caixa);
      color: var(--mv-lista-texto);
    }
    .contorno:hover {
      background: var(--mv-lista-botao-hover);
    }
    .link {
      padding: 0;
      border: 0;
      background: none;
      color: var(--mv-lista-ativo-texto);
      font: 600 15px/1.5 var(--mv-fonte);
      text-decoration: underline;
      cursor: pointer;
    }
    button:focus-visible,
    input:focus-visible {
      outline: 2px solid var(--mv-cor-marca);
      outline-offset: 2px;
    }
  `,
})
export class ModalDeCargos implements OnInit {
  private readonly servico = inject(MotoristasService);
  private readonly dialogo = inject<DialogRef<boolean>>(DialogRef);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly cargos = signal<CargoDaLista[]>([]);
  protected readonly edicao = signal<Edicao>({ tipo: 'nenhuma' });
  protected readonly nome = signal('');
  protected readonly erro = signal<string | null>(null);
  protected readonly enviando = signal(false);
  private mudou = false;

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.cargos().subscribe({
      next: (cargos) => {
        this.cargos.set(cargos);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected ativos(n: number): string {
    return n === 0 ? 'nenhum operador ativo' : `${n} ${n === 1 ? 'operador ativo' : 'operadores ativos'}`;
  }

  protected emRenomear(c: CargoDaLista): boolean {
    const e = this.edicao();
    return e.tipo === 'renomear' && e.cargo.id === c.id;
  }

  protected emExcluir(c: CargoDaLista): boolean {
    const e = this.edicao();
    return e.tipo === 'excluir' && e.cargo.id === c.id;
  }

  protected novo(): void {
    this.abrir({ tipo: 'novo' }, '');
  }

  protected renomear(c: CargoDaLista): void {
    this.abrir({ tipo: 'renomear', cargo: c }, c.nome);
  }

  protected pedirExclusao(c: CargoDaLista): void {
    this.abrir({ tipo: 'excluir', cargo: c }, '');
  }

  protected cancelar(): void {
    this.abrir({ tipo: 'nenhuma' }, '');
  }

  protected digitou(evento: Event): void {
    this.nome.set((evento.target as HTMLInputElement).value);
    this.erro.set(null);
  }

  /** Cria ou renomeia, depois de conferir o nome com as regras do servidor (RN-4). */
  protected salvar(): void {
    const e = this.edicao();
    if (this.enviando() || (e.tipo !== 'novo' && e.tipo !== 'renomear')) {
      return;
    }
    const nome = this.nome().trim().replace(/\s+/g, ' ');
    const erro = erroDoNome(
      nome,
      this.cargos().filter((c) => e.tipo === 'novo' || c.id !== e.cargo.id),
    );
    if (erro) {
      this.erro.set(erro);
      return;
    }
    this.enviando.set(true);
    const pedido: Observable<unknown> =
      e.tipo === 'novo' ? this.servico.criarCargo(nome) : this.servico.renomearCargo(e.cargo.id, nome);
    pedido.subscribe({
      next: () => this.concluido(),
      error: (falha: HttpErrorResponse) => this.recusado(falha),
    });
  }

  protected excluir(c: CargoDaLista): void {
    if (this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.servico.excluirCargo(c.id).subscribe({
      next: () => this.concluido(),
      error: (falha: HttpErrorResponse) => this.recusado(falha),
    });
  }

  protected fechar(): void {
    this.dialogo.close(this.mudou);
  }

  private abrir(edicao: Edicao, nome: string): void {
    this.edicao.set(edicao);
    this.nome.set(nome);
    this.erro.set(null);
  }

  private concluido(): void {
    this.mudou = true;
    this.enviando.set(false);
    this.abrir({ tipo: 'nenhuma' }, '');
    this.servico.cargos().subscribe({
      next: (cargos) => this.cargos.set(cargos),
      error: () => this.estado.set('erro'),
    });
  }

  private recusado(falha: HttpErrorResponse): void {
    this.enviando.set(false);
    const corpo = falha.error as { title?: string; erros?: Record<string, string> } | null;
    if (falha.status === 422 || falha.status === 404 || falha.status === 403) {
      this.erro.set(corpo?.erros?.['nome'] ?? corpo?.title ?? 'Não foi possível salvar.');
      return;
    }
    this.erro.set('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
  }
}

/** As mesmas mensagens do servidor (051a, RN-4): 2 a 40 caracteres, único sem maiúsculas nem acentos. */
export function erroDoNome(nome: string, outros: readonly CargoDaLista[]): string | null {
  if (!nome) {
    return 'Informe o nome do cargo';
  }
  if (nome.length < 2 || nome.length > 40) {
    return 'Use de 2 a 40 caracteres';
  }
  const chave = normalizar(nome);
  if (outros.some((c) => normalizar(c.nome) === chave)) {
    return 'Já existe um cargo com este nome.';
  }
  return null;
}
