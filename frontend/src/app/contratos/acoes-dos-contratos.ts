import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentType } from '@angular/cdk/portal';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { hojeEmSaoPaulo } from '../documentos/aba-documentos';
import { Cliente, Contrato, ContratosService, ResumoDoContrato, dataBr } from './contrato';
import { DadosDoModalDeMotivo, ModalDeMotivo } from './modal-de-motivo';
import {
  DadosDoPainelDoCliente,
  PainelDoCliente,
  ResultadoDoPainelDoCliente,
} from './painel-do-cliente';
import {
  DadosDoPainelDoContrato,
  PainelDoContrato,
  ResultadoDoPainelDoContrato,
} from './painel-do-contrato';

/** O que mudou, para a tela recarregar; {@code contrato} quando um contrato novo foi cadastrado. */
export interface Mudanca {
  mudou: boolean;
  contrato?: Contrato;
}

/**
 * Ações de Clientes e contratos (014c), comuns à lista e à ficha: abrem o painel ou o modal, chamam a
 * API e mostram o aviso. Cada uma devolve se algo mudou.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDosContratos {
  private readonly dialogo = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly servico = inject(ContratosService);
  private readonly avisos = inject(AvisosService);
  private readonly relogio = inject(Relogio);

  /** "Novo cliente" (RN-4 e RN-5): depois de salvar, oferece cadastrar o contrato dele. */
  async novoCliente(clientes: Cliente[], contratos: ResumoDoContrato[]): Promise<Mudanca> {
    const r = await this.painel<ResultadoDoPainelDoCliente, DadosDoPainelDoCliente>(PainelDoCliente, {
      clientes,
    });
    if (r?.tipo !== 'cadastrado') {
      return { mudou: false };
    }
    if (!r.novoContrato) {
      this.avisos.mostrar({ texto: `Cliente ${r.cliente.nome} cadastrado.` });
      return { mudou: true };
    }
    const novo = await this.novoContrato([...clientes, r.cliente], contratos, r.cliente.id);
    return { mudou: true, contrato: novo.contrato };
  }

  async editarCliente(cliente: Cliente, clientes: Cliente[], podeDesativar: boolean): Promise<boolean> {
    const r = await this.painel<ResultadoDoPainelDoCliente, DadosDoPainelDoCliente>(PainelDoCliente, {
      cliente,
      clientes,
      podeDesativar,
    });
    if (r?.tipo === 'desativar') {
      return this.desativarCliente(cliente);
    }
    if (r?.tipo !== 'editado') {
      return false;
    }
    this.avisos.mostrar({
      texto:
        r.mudancas === 0
          ? `Nada mudou no cliente ${cliente.nome}.`
          : `Alterações do cliente ${r.cliente.nome} salvas e registradas no histórico.`,
    });
    return r.mudancas > 0;
  }

  async desativarCliente(cliente: Cliente): Promise<boolean> {
    const r = await this.modal({ tipo: 'desativar', cliente });
    if (!r) {
      return false;
    }
    this.avisos.mostrar({ texto: `O cliente ${cliente.nome} foi desativado.` });
    return true;
  }

  /** Sem motivo e sem modal, como o ônibus (RN-7). */
  async reativarCliente(cliente: Cliente): Promise<boolean> {
    try {
      await firstValueFrom(this.servico.reativarCliente(cliente.id));
      this.avisos.mostrar({ texto: `O cliente ${cliente.nome} foi reativado.` });
      return true;
    } catch {
      this.avisos.mostrar({ texto: `Não foi possível reativar o cliente ${cliente.nome} agora. Tente de novo.` });
      return false;
    }
  }

  async novoContrato(clientes: Cliente[], contratos: ResumoDoContrato[], cliente?: string): Promise<Mudanca> {
    const r = await this.painel<ResultadoDoPainelDoContrato, DadosDoPainelDoContrato>(PainelDoContrato, {
      clientes,
      contratos,
      cliente,
    });
    if (r?.tipo !== 'cadastrado') {
      return { mudou: false };
    }
    this.avisos.mostrar({
      texto: `Contrato ${r.contrato.numero} cadastrado.`,
      acao: { rotulo: 'Ver ficha', rota: ['/clientes', r.contrato.id] },
    });
    return { mudou: true, contrato: r.contrato };
  }

  /** "Editar contrato" (RN-9 a RN-14): os turnos em uso vêm antes, para o remover ficar desabilitado. */
  async editarContrato(contrato: Contrato, clientes: Cliente[], contratos: ResumoDoContrato[]): Promise<boolean> {
    let turnosEmUso: string[];
    try {
      turnosEmUso = await firstValueFrom(this.servico.turnosEmUso(contrato.id));
    } catch {
      this.avisos.mostrar({ texto: 'Não foi possível abrir a edição agora. Verifique sua conexão e tente de novo.' });
      return false;
    }
    const r = await this.painel<ResultadoDoPainelDoContrato, DadosDoPainelDoContrato>(PainelDoContrato, {
      contrato,
      clientes,
      contratos,
      turnosEmUso,
    });
    if (r?.tipo !== 'editado') {
      return false;
    }
    this.avisos.mostrar({
      texto:
        r.mudancas === 0
          ? `Nada mudou no contrato ${contrato.numero}.`
          : `Alterações do contrato ${contrato.numero} salvas e registradas no histórico.`,
    });
    return r.mudancas > 0;
  }

  async encerrar(contrato: Contrato): Promise<boolean> {
    const r = (await this.modal({
      tipo: 'encerrar',
      contrato,
      hoje: hojeEmSaoPaulo(this.relogio.agora()),
    })) as Contrato | undefined;
    if (!r) {
      return false;
    }
    this.avisos.mostrar({
      texto: `O contrato ${contrato.numero} encerra em ${dataBr(r.encerramento ?? r.vigenciaFim)}.`,
    });
    return true;
  }

  async cancelarEncerramento(contrato: Contrato): Promise<boolean> {
    const r = await this.modal({ tipo: 'cancelar', contrato });
    if (!r) {
      return false;
    }
    this.avisos.mostrar({ texto: `O encerramento do contrato ${contrato.numero} foi cancelado.` });
    return true;
  }

  private painel<R, D>(componente: ComponentType<unknown>, dados: D): Promise<R | undefined> {
    const ref = this.dialogo.open<R, D>(componente, {
      data: dados,
      ariaLabelledBy: 'mv-titulo-painel',
      positionStrategy: this.overlay.position().global().top('0').right('0'),
      width: 'min(680px, 100vw)',
      height: '100vh',
      backdropClass: 'mv-veu-painel',
      disableClose: true,
    });
    return firstValueFrom(ref.closed);
  }

  private modal(dados: DadosDoModalDeMotivo): Promise<Cliente | Contrato | undefined> {
    const ref = this.dialogo.open<Cliente | Contrato, DadosDoModalDeMotivo>(ModalDeMotivo, {
      data: dados,
      ariaLabelledBy: 'mv-titulo-motivo',
      backdropClass: 'mv-veu-modal-claro',
    });
    return firstValueFrom(ref.closed);
  }
}
