import { Dialog } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import {
  AVISO_DE_CONTA_EXISTENTE,
  AcoesDeUsuarios,
  textoDaContaExistente,
} from './acoes-de-usuarios';
import { ModalUsuarioCadastrado } from './modal-usuario-cadastrado';
import { ResultadoDoCadastro } from './usuarios';

const PATRICIA_NA_EVS: ResultadoDoCadastro = {
  contaNova: false,
  nome: 'Patrícia Moura',
  email: 'patricia.moura@exemplo.com.br',
  acessos: [
    { empresaId: 'e3', codigo: 'EVS', nome: 'Expresso Vale Sereno', perfil: 'administrativo' },
  ],
  senhaProvisoria: null,
};

const RAFAEL: ResultadoDoCadastro = {
  contaNova: true,
  nome: 'Rafael Toledo',
  email: 'rafael.toledo@exemplo.com.br',
  acessos: [{ empresaId: 'e1', codigo: 'IML', nome: 'Irmãos Lessa', perfil: 'trafego' }],
  senhaProvisoria: 'Ab3Cd4Ef5Gh6',
};

describe('Ações do cadastro de usuários (demanda 008)', () => {
  let abertos: { componente: unknown; config: { disableClose?: boolean } | undefined }[];
  let resultados: Subject<ResultadoDoCadastro | undefined>[];

  beforeEach(() => {
    abertos = [];
    resultados = [];
    const dialogoFalso = {
      open: (componente: unknown, config?: { disableClose?: boolean }) => {
        abertos.push({ componente, config });
        const fechado = new Subject<ResultadoDoCadastro | undefined>();
        resultados.push(fechado);
        return { closed: fechado };
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Dialog, useValue: dialogoFalso },
      ],
    });
  });

  it('CA-15: conta existente mostra o aviso, sem o modal da senha', async () => {
    const avisos = TestBed.inject(AvisosService);
    const promessa = TestBed.inject(AcoesDeUsuarios).novo();
    resultados[0].next(PATRICIA_NA_EVS);
    resultados[0].complete();
    expect(await promessa).toBe(true);
    expect(abertos).toHaveLength(1);
    // Sem sessão carregada, a empresa da sessão não está entre as cadastradas: o aviso as lista.
    expect(avisos.atual()!.texto).toContain(AVISO_DE_CONTA_EXISTENTE);
    avisos.fechar();
  });

  it('RN-16 e RN-17: conta nova abre o modal "Usuário cadastrado", que só fecha em "Fechar"', async () => {
    const promessa = TestBed.inject(AcoesDeUsuarios).novo();
    resultados[0].next(RAFAEL);
    resultados[0].complete();
    await vi.waitFor(() => expect(abertos).toHaveLength(2));
    expect(abertos[1].componente).toBe(ModalUsuarioCadastrado);
    expect(abertos[1].config?.disableClose).toBe(true);
    resultados[1].next(undefined);
    resultados[1].complete();
    expect(await promessa).toBe(true);
  });

  it('Cancelar (ou Esc) no painel não muda nada', async () => {
    const promessa = TestBed.inject(AcoesDeUsuarios).novo();
    resultados[0].next(undefined);
    resultados[0].complete();
    expect(await promessa).toBe(false);
  });

  it('RN-14 e RN-17: o aviso só lista as empresas quando a da sessão ficou de fora', () => {
    expect(textoDaContaExistente(PATRICIA_NA_EVS, 'e3')).toBe(AVISO_DE_CONTA_EXISTENTE);
    expect(textoDaContaExistente(PATRICIA_NA_EVS, 'e1')).toBe(
      `${AVISO_DE_CONTA_EXISTENTE} Empresas: EVS · Expresso Vale Sereno — Administrativo.`,
    );
  });
});
