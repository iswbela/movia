import {
  PERSONALIZADO,
  atalhosDoFuturo,
  atalhosDoPassado,
  diaEmSaoPaulo,
  intervalo,
  mesAnterior,
  somarDias,
} from './periodo';

describe('Período com atalhos (polimento de Viagens e Ocorrências)', () => {
  it('o dia de hoje é o de São Paulo, não o de UTC', () => {
    expect(diaEmSaoPaulo(new Date('2026-10-07T02:30:00Z'))).toBe('2026-10-06');
    expect(diaEmSaoPaulo(new Date('2026-10-06T09:40:00Z'))).toBe('2026-10-06');
  });

  it('somar dias vira o mês e o ano', () => {
    expect(somarDias('2026-10-01', -1)).toBe('2026-09-30');
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('o mês anterior com o rótulo "Setembro/2026"; em janeiro, dezembro do ano anterior', () => {
    expect(mesAnterior('2026-10-06')).toEqual({
      chave: 'mes-anterior',
      rotulo: 'Setembro/2026',
      de: '2026-09-01',
      ate: '2026-09-30',
    });
    expect(mesAnterior('2027-01-15')).toMatchObject({
      rotulo: 'Dezembro/2026',
      de: '2026-12-01',
      ate: '2026-12-31',
    });
    expect(mesAnterior('2028-03-01').ate).toBe('2028-02-29');
  });

  it('passado: sem "Hoje", os 7 dias terminam ontem; com "Hoje", terminam hoje', () => {
    const semHoje = atalhosDoPassado('2026-10-06', false);
    expect(semHoje.map((a) => a.rotulo)).toEqual([
      'Ontem',
      'Últimos 7 dias',
      'Setembro/2026',
      'Personalizado',
    ]);
    expect(semHoje[1]).toMatchObject({ de: '2026-09-29', ate: '2026-10-05' });
    const comHoje = atalhosDoPassado('2026-10-06', true);
    expect(comHoje[0]).toMatchObject({ rotulo: 'Hoje', de: '2026-10-06', ate: '2026-10-06' });
    expect(comHoje[2]).toMatchObject({ de: '2026-09-30', ate: '2026-10-06' });
  });

  it('futuro: Amanhã, Próximos 7 e 30 dias a partir de amanhã', () => {
    expect(atalhosDoFuturo('2026-10-06').map((a) => [a.rotulo, a.de, a.ate])).toEqual([
      ['Amanhã', '2026-10-07', '2026-10-07'],
      ['Próximos 7 dias', '2026-10-07', '2026-10-13'],
      ['Próximos 30 dias', '2026-10-07', '2026-11-05'],
      ['Personalizado', '', ''],
    ]);
  });

  it('o intervalo: do atalho, das datas no personalizado e vazio sem período', () => {
    const [ontem, , , personalizado] = atalhosDoPassado('2026-10-06', false);
    expect(intervalo(ontem, '2026-01-01', '')).toEqual({ de: '2026-10-05', ate: '2026-10-05' });
    expect(personalizado.chave).toBe(PERSONALIZADO);
    expect(intervalo(personalizado, '2026-09-01', '')).toEqual({ de: '2026-09-01', ate: '' });
    expect(intervalo(undefined, '2026-09-01', '2026-09-30')).toEqual({ de: '', ate: '' });
  });
});
