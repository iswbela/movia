import { describe, expect, it } from 'vitest';

import { acessoDoMenu, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';
import { tem } from '../nucleo/permissoes';
import { podeTrocarEscala } from '../escala/escala-api';
import { podeMexerNaOs } from '../manutencao/manutencao';
import { podeFecharPonto, podeImportarPonto, podeReabrirPonto } from '../ponto/ponto-api';
import { podeAvisar } from '../pendencias/pendencia';
import { ROTULO_DO_PERFIL } from '../usuarios/usuarios';
import { ItemDoMenu, MENU, barraDoAcesso, menuDoAcesso } from './menu';

/** O item de operadores (a trilha das telas de motorista pode trocar o rótulo dele). */
const OPERADORES = MENU.find((i) => i.permissao === 'acessar_operadores')!.rotulo;

function rotulos(itens: readonly ItemDoMenu[]): string[] {
  return itens.flatMap((i) =>
    i.filhos ? [`${i.rotulo}: ${rotulos(i.filhos).join(', ')}`] : [i.rotulo],
  );
}

/** O menu de cada perfil antes da 050a (os `perfis` de cada item do `menu.ts` antigo). */
const ANTES: Record<string, string[]> = {
  administrador: [
    'Início',
    'Operação: Escala do dia, Fadiga, Ocorrências',
    'Viagens',
    'Mapa',
    'Alertas',
    'Ônibus',
    'Manutenção',
    OPERADORES,
    'Ponto',
    'Clientes e linhas',
    'Financeiro',
    'Relatórios',
    'Usuários',
    'Configurações',
  ],
  diretor: [
    'Início',
    'Operação: Escala do dia, Fadiga, Ocorrências',
    'Viagens',
    'Mapa',
    'Alertas',
    'Ônibus',
    'Manutenção',
    OPERADORES,
    'Ponto',
    'Clientes e linhas',
    'Financeiro',
    'Relatórios',
  ],
  administrativo: [
    'Início',
    'Operação: Escala do dia, Fadiga, Ocorrências',
    'Viagens',
    'Mapa',
    'Alertas',
    'Ônibus',
    'Manutenção',
    OPERADORES,
    'Ponto',
    'Clientes e linhas',
    'Financeiro',
    'Relatórios',
  ],
  trafego: [
    'Início',
    'Operação: Escala do dia, Fadiga, Ocorrências',
    'Viagens',
    'Mapa',
    'Alertas',
    'Ônibus',
    'Manutenção',
    OPERADORES,
    'Clientes e linhas',
    'Relatórios',
  ],
  manutencao: ['Início', 'Operação: Ocorrências', 'Alertas', 'Ônibus', 'Manutenção'],
};

describe('050a: menu e botões pelas permissões', () => {
  for (const [perfil, esperado] of Object.entries(ANTES)) {
    it(`CA-2: ${perfil} vê no menu exatamente os itens de antes`, () => {
      expect(rotulos(menuDoAcesso(acessoDoMenu(perfil)))).toEqual(esperado);
    });
  }

  it('CA-2: a barra do celular segue o menu (a manutenção não vê Escala nem Viagens)', () => {
    expect(barraDoAcesso(acessoDoMenu('trafego')).map((i) => i.rotulo)).toEqual([
      'Início',
      'Escala',
      'Alertas',
      'Viagens',
    ]);
    expect(barraDoAcesso(acessoDoMenu('manutencao')).map((i) => i.rotulo)).toEqual([
      'Início',
      'Alertas',
    ]);
  });

  it('CA-8: o admin do sistema vê o menu do Administrador e o grupo Plataforma', () => {
    expect(rotulos(menuDoAcesso(acessoDoMenu('administrador', true)))).toEqual([
      ...ANTES['administrador'],
      'Plataforma: Clientes, Perfis, Admins do sistema',
    ]);
  });

  it('CA-7: Usuários e Configurações só para o Administrador; nenhuma permissão os libera', () => {
    const tudoSemAdministrador = { permissoes: acessoDoMenu('administrador').permissoes };
    expect(rotulos(menuDoAcesso(tudoSemAdministrador))).not.toContain('Usuários');
    expect(rotulos(menuDoAcesso(tudoSemAdministrador))).not.toContain('Configurações');
  });

  it('CA-3: Júlio (Tráfego) troca a escala e avisa; não abre OS', () => {
    const julio = permissoesDoPerfil('trafego');
    expect(podeTrocarEscala(julio)).toBe(true);
    expect(podeAvisar(julio)).toBe(true);
    expect(podeMexerNaOs(julio)).toBe(false);
    expect(tem(julio, 'editar_onibus')).toBe(false);
  });

  it('CA-3: Edson (Manutenção) abre conserto e não vê operadores', () => {
    const edson = permissoesDoPerfil('manutencao');
    expect(podeMexerNaOs(edson)).toBe(true);
    expect(tem(edson, 'acessar_operadores')).toBe(false);
  });

  it('CA-3: Patrícia (Administrativo) importa e fecha o mês do ponto, e não reabre', () => {
    const patricia = permissoesDoPerfil('administrativo');
    expect(podeImportarPonto(patricia)).toBe(true);
    expect(podeFecharPonto(patricia)).toBe(true);
    expect(podeReabrirPonto(patricia)).toBe(false);
  });

  it('CA-5: Tráfego e Manutenção juntos somam as permissões no menu e nos botões', () => {
    const juntos = [...permissoesDoPerfil('trafego'), ...permissoesDoPerfil('manutencao')];
    expect(podeTrocarEscala(juntos)).toBe(true);
    expect(podeMexerNaOs(juntos)).toBe(true);
    expect(rotulos(menuDoAcesso({ permissoes: juntos }))).toEqual(ANTES['trafego']);
  });

  it('CA-13: o perfil administrador aparece como "Administrador"', () => {
    expect(ROTULO_DO_PERFIL.administrador).toBe('Administrador');
  });

  it('um grupo sem nenhum item liberado some', () => {
    expect(rotulos(menuDoAcesso({ permissoes: ['acessar_onibus'] }))).toEqual(['Início', 'Ônibus']);
  });
});
