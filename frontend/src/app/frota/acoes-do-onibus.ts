import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { ModalDesativar } from './modal-desativar';
import { Onibus, OnibusService } from './onibus';
import { DadosDoPainel, PainelDoOnibus, ResultadoDoPainel } from './painel-do-onibus';

/**
 * Ações do cadastro de ônibus, comuns à lista e à ficha (demanda 006): abrem o painel ou o modal,
 * chamam a API e mostram o aviso. Cada uma devolve se algo mudou, para a tela recarregar.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDoOnibus {
  private readonly dialogo = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly servico = inject(OnibusService);
  private readonly avisos = inject(AvisosService);

  async novo(frota: Onibus[]): Promise<boolean> {
    const resultado = await this.abrirPainel({ frota });
    if (resultado?.tipo !== 'cadastrado') {
      return false;
    }
    this.avisos.mostrar({
      texto: `O ${resultado.onibus.prefixo} foi cadastrado.`,
      acao: { rotulo: 'Ver ficha', rota: ['/cadastros/onibus', resultado.onibus.id] },
    });
    return true;
  }

  async editar(onibus: Onibus, frota: Onibus[]): Promise<boolean> {
    const resultado = await this.abrirPainel({ onibus, frota });
    if (resultado?.tipo !== 'editado') {
      return false;
    }
    const n = resultado.mudancas;
    this.avisos.mostrar({
      texto:
        n === 0
          ? `Nada mudou no ${onibus.prefixo}.`
          : `Alterações do ${onibus.prefixo} salvas e registradas no histórico (${n} ${n === 1 ? 'mudança' : 'mudanças'}).`,
    });
    return n > 0;
  }

  async desativar(onibus: Onibus): Promise<boolean> {
    const ref = this.dialogo.open<string>(ModalDesativar, {
      data: onibus,
      ariaLabelledBy: 'mv-titulo-desativar',
      backdropClass: 'mv-veu-modal-claro',
    });
    const motivo = await firstValueFrom(ref.closed);
    if (!motivo) {
      return false;
    }
    this.avisos.mostrar({
      texto: `O ${onibus.prefixo} foi desativado (${motivo.toLowerCase()}). A ficha continua em Situação › Desativados.`,
    });
    return true;
  }

  async reativar(onibus: Onibus): Promise<boolean> {
    try {
      await firstValueFrom(this.servico.reativar(onibus.id));
      this.avisos.mostrar({ texto: `O ${onibus.prefixo} voltou para a frota.` });
      return true;
    } catch {
      this.avisos.mostrar({ texto: `Não foi possível reativar o ${onibus.prefixo} agora. Tente de novo.` });
      return false;
    }
  }

  private abrirPainel(dados: DadosDoPainel): Promise<ResultadoDoPainel | undefined> {
    const ref = this.dialogo.open<ResultadoDoPainel, DadosDoPainel>(PainelDoOnibus, {
      data: dados,
      ariaLabelledBy: 'mv-titulo-painel',
      positionStrategy: this.overlay.position().global().top('0').right('0'),
      width: 'min(620px, 100vw)',
      height: '100vh',
      backdropClass: 'mv-veu-painel',
    });
    return firstValueFrom(ref.closed);
  }
}
