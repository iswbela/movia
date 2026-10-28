import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { ConfiguracaoDaImportacao, linhasComErro } from '../importacao/importacao';
import { ModalDeImportacao, ResultadoDaImportacao } from '../importacao/modal-de-importacao';
import { TEXTOS_DA_IMPORTACAO_DE_MOTORISTAS } from './importacao-de-motoristas';
import { ModalDeCargos } from './modal-de-cargos';
import { ModalDesativarMotorista } from './modal-desativar-motorista';
import { DadosDaFicha, MotoristaDaLista, MotoristasService } from './motorista';
import { DadosDoPainel, PainelDoMotorista, ResultadoDoPainel } from './painel-do-motorista';

/**
 * Ações do cadastro de operadores, comuns à lista e à ficha (013b, 051a): abrem o painel ou o modal,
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
      acao: { rotulo: 'Ver ficha', rota: ['/operadores', resultado.motorista.id] },
    });
    return true;
  }

  /** Na lista só há a linha: a ficha é carregada para ter a versão e as máscaras. */
  async editar(motorista: DadosDaFicha | MotoristaDaLista): Promise<boolean> {
    let ficha: DadosDaFicha;
    try {
      ficha = 'versao' in motorista ? motorista : await firstValueFrom(this.servico.buscar(motorista.id));
    } catch {
      this.avisos.mostrar({ texto: 'Não foi possível carregar o operador. Verifique sua conexão e tente de novo.' });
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

  /**
   * Modal "Importar planilha" da 012, com os textos dos motoristas (demanda 012b). Depois de importar,
   * o aviso "2 motoristas cadastrados pela planilha …" com "Ver importação" (RN-11).
   * @param aoImportar chamado depois de cada importação, para a tela recarregar a lista
   */
  async importar(aoImportar: () => void, abrirImportacao?: string): Promise<boolean> {
    const config: ConfiguracaoDaImportacao = {
      oQue: 'motoristas',
      textos: TEXTOS_DA_IMPORTACAO_DE_MOTORISTAS,
      abrirImportacao,
    };
    const ref = this.dialogo.open<ResultadoDaImportacao, ConfiguracaoDaImportacao>(
      ModalDeImportacao,
      {
        data: config,
        ariaLabelledBy: 'mv-titulo-importacao',
        backdropClass: 'mv-veu-modal-claro',
      },
    );
    const resultado = await firstValueFrom(ref.closed);
    if (!resultado) {
      return false;
    }
    const i = resultado.importada;
    const fora =
      i.comErro === 0
        ? ''
        : ` ${linhasComErro(i.comErro)} ${i.comErro === 1 ? 'ficou' : 'ficaram'} de fora.`;
    this.avisos.mostrar({
      texto: `${TEXTOS_DA_IMPORTACAO_DE_MOTORISTAS.cadastrados(i.cadastrados)} pela planilha ${i.arquivo}.${fora}`,
      acao: { rotulo: 'Ver importação', executar: () => void this.importar(aoImportar, i.id) },
    });
    aoImportar();
    return true;
  }

  /** Modal "Cargos" (051a, RN-4): devolve se algum cargo mudou, para a lista recarregar. */
  async cargos(): Promise<boolean> {
    const ref = this.dialogo.open<boolean>(ModalDeCargos, {
      ariaLabelledBy: 'mv-titulo-cargos',
      backdropClass: 'mv-veu-modal-claro',
    });
    return (await firstValueFrom(ref.closed)) === true;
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
