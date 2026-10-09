import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { ModalDesativarMotorista } from './modal-desativar-motorista';
import { DadosDaFicha, MotoristaDaLista, MotoristasService } from './motorista';
import { DadosDoPainel, PainelDoMotorista, ResultadoDoPainel } from './painel-do-motorista';

/**
 * Ações do cadastro de motoristas, comuns à lista e à ficha (013b): abrem o painel ou o modal,
 * chamam a API e mostram o aviso. Cada uma devolve se algo mudou, para a tela recarregar.
 */
@Injectable({ providedIn: 'root' })
export class AcoesDoMotorista {
  private readonly dialogo = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly servico = inject(MotoristasService);
  private readonly avisos = inject(AvisosService);

  async novo(): Promise<boolean> {
    const resultado = await this.abrirPainel({});
    if (resultado?.tipo !== 'cadastrado') {
      return false;
    }
    this.avisos.mostrar({
      texto: `O cadastro de ${resultado.motorista.nome} foi salvo.`,
      acao: { rotulo: 'Ver ficha', rota: ['/cadastros/motoristas', resultado.motorista.id] },
    });
    return true;
  }

  /** Na lista só há a linha: a ficha é carregada para ter a versão e as máscaras. */
  async editar(motorista: DadosDaFicha | MotoristaDaLista): Promise<boolean> {
    let ficha: DadosDaFicha;
    try {
      ficha = 'versao' in motorista ? motorista : await firstValueFrom(this.servico.buscar(motorista.id));
    } catch {
      this.avisos.mostrar({ texto: 'Não foi possível carregar o motorista. Verifique sua conexão e tente de novo.' });
      return false;
    }
    const resultado = await this.abrirPainel({ motorista: ficha });
    if (resultado?.tipo !== 'editado') {
      return false;
    }
    const n = resultado.mudancas;
    this.avisos.mostrar({
      texto:
        n === 0
          ? `Nada mudou no cadastro de ${ficha.nome}.`
          : `Alterações de ${ficha.nome} salvas e registradas no histórico (${n} ${n === 1 ? 'mudança' : 'mudanças'}).`,
    });
    return n > 0;
  }

  async desativar(motorista: DadosDaFicha | MotoristaDaLista): Promise<boolean> {
    const ref = this.dialogo.open<string>(ModalDesativarMotorista, {
      data: motorista,
      ariaLabelledBy: 'mv-titulo-desativar',
      backdropClass: 'mv-veu-modal-claro',
    });
    const motivo = await firstValueFrom(ref.closed);
    if (!motivo) {
      return false;
    }
    this.avisos.mostrar({
      texto: `O cadastro de ${motorista.nome} foi desativado (${motivo.toLowerCase()}). A ficha continua em Situação › Desativados.`,
    });
    return true;
  }

  async reativar(motorista: DadosDaFicha | MotoristaDaLista): Promise<boolean> {
    try {
      await firstValueFrom(this.servico.reativar(motorista.id));
      this.avisos.mostrar({ texto: `O cadastro de ${motorista.nome} foi reativado.` });
      return true;
    } catch {
      this.avisos.mostrar({
        texto: `Não foi possível reativar o cadastro de ${motorista.nome} agora. Tente de novo.`,
      });
      return false;
    }
  }

  private abrirPainel(dados: DadosDoPainel): Promise<ResultadoDoPainel | undefined> {
    const ref = this.dialogo.open<ResultadoDoPainel, DadosDoPainel>(PainelDoMotorista, {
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
