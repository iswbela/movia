import { EntradaDoHistorico, dataEHora, diaEMes, linhasDaEntrada } from './onibus';

function entrada(parte: Partial<EntradaDoHistorico>): EntradaDoHistorico {
  return { ocorridoEm: '2026-10-07T17:32:00Z', autorNome: 'Marcela Bastos', autorAdminDoSistema: false, operacao: 'alteracao', alteracoes: [], motivo: null, ...parte };
}

describe('textos do histórico do ônibus (RN-12 e RN-13 da demanda 006)', () => {
  it('data e hora no fuso de São Paulo', () => {
    expect(dataEHora('2026-10-07T17:32:00Z')).toBe('07/10/2026, 14:32');
    expect(diaEMes('2026-10-07T17:32:00Z')).toBe('07/10');
  });

  it('criação, desativação e reativação', () => {
    expect(linhasDaEntrada(entrada({ operacao: 'criacao' }))).toEqual(['Cadastrou o ônibus']);
    expect(linhasDaEntrada(entrada({ operacao: 'desativacao', motivo: 'Vendido' }))).toEqual(['Desativou o ônibus (vendido)']);
    expect(linhasDaEntrada(entrada({ operacao: 'reativacao' }))).toEqual(['Reativou o ônibus']);
  });

  it('012 CA-15: a criação pela planilha diz de qual arquivo veio', () => {
    expect(
      linhasDaEntrada(entrada({ operacao: 'criacao', detalhe: { planilha: 'frota-lessa-exemplo.xlsx' } })),
    ).toEqual(['Cadastrou o ônibus pela importação da planilha frota-lessa-exemplo.xlsx']);
  });

  it('024b CA-9 e CA-16: o km atualizado pela conclusão da OS traz o motivo', () => {
    expect(
      linhasDaEntrada(
        entrada({
          alteracoes: [{ campo: 'kmAtual', antes: '333629', depois: '333700', sensivel: false }],
          motivo: 'Conclusão da OS-0238',
        }),
      ),
    ).toEqual(['Km atual: 333.629 → 333.700', 'Motivo: Conclusão da OS-0238']);
  });

  it('alteração: uma linha por campo, com rótulos e valores da tela', () => {
    const linhas = linhasDaEntrada(
      entrada({
        alteracoes: [
          { campo: 'kmAtual', antes: '778310', depois: '781200', sensivel: false },
          { campo: 'acessibilidade', antes: 'false', depois: 'true', sensivel: false },
          { campo: 'arCondicionado', antes: 'true', depois: 'false', sensivel: false },
          { campo: 'tipo', antes: 'onibus', depois: 'micro', sensivel: false },
          { campo: 'carroceria', antes: null, depois: 'Caio Apache Vip', sensivel: false },
          { campo: 'ativo', antes: 'true', depois: 'false', sensivel: false },
        ],
      }),
    );
    expect(linhas).toEqual([
      'Km atual: 778.310 → 781.200',
      'Acessibilidade: sem elevador → com elevador',
      'Ar-condicionado: com → sem',
      'Tipo: Ônibus → Micro',
      'Carroceria: — → Caio Apache Vip',
    ]);
  });
});
