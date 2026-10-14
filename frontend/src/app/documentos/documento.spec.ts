import { EntradaDoHistorico, linhasDaEntrada } from '../frota/onibus';
import { linhasDaEntrada as linhasDaEntradaDoMotorista } from '../motoristas/motorista';
import { avisoDoRegistro, hojeEmSaoPaulo } from './aba-documentos';
import {
  LinhaDeDocumento,
  SITUACAO_VAZIA,
  donoMotorista,
  donoOnibus,
  emLista,
  naFrase,
  notaDoParado,
  notaDoParadoHaDias,
  pendentes,
  quadroDoMotorista,
  quadroDoOnibus,
  textoDaSituacao,
} from './documento';
import { dataDigitada } from './modal-do-documento';

function linha(parcial: Partial<LinhaDeDocumento>): LinhaDeDocumento {
  return {
    tipoId: 't1',
    tipo: 'Seguro APP/RC',
    obrigatorio: true,
    aberturaRegistrada: false,
    documentoId: 'd1',
    validade: '2026-10-15',
    situacao: 'EM_DIA',
    diasParaVencer: 40,
    temArquivo: false,
    arquivoNome: null,
    ...parcial,
  };
}

describe('Textos dos documentos (demanda 011a)', () => {
  it('RN-8: texto do chip de cada situação', () => {
    expect(textoDaSituacao(linha({ situacao: 'VENCIDO', diasParaVencer: -6 }))).toBe(
      'vencido há 6 dias',
    );
    expect(textoDaSituacao(linha({ situacao: 'VENCIDO', diasParaVencer: -1 }))).toBe(
      'vencido há 1 dia',
    );
    expect(textoDaSituacao(linha({ situacao: 'CRITICO', diasParaVencer: 0 }))).toBe('vence hoje');
    expect(textoDaSituacao(linha({ situacao: 'CRITICO', diasParaVencer: 1 }))).toBe('vence amanhã');
    expect(textoDaSituacao(linha({ situacao: 'CRITICO', diasParaVencer: 9 }))).toBe(
      'vence em 9 dias',
    );
    expect(textoDaSituacao(linha({ situacao: 'ATENCAO', diasParaVencer: 22 }))).toBe(
      'vence em 22 dias',
    );
    expect(textoDaSituacao(linha({ situacao: 'EM_DIA' }))).toBe('em dia');
    expect(
      textoDaSituacao(
        linha({ situacao: 'SEM_DATA', validade: null, documentoId: null, diasParaVencer: null }),
      ),
    ).toBe('sem data — completar');
  });

  it('nome do tipo no meio da frase: minúsculo, menos siglas', () => {
    expect(naFrase('Licença de fretamento')).toBe('licença de fretamento');
    expect(naFrase('Seguro APP/RC')).toBe('seguro APP/RC');
    expect(naFrase('CRLV')).toBe('CRLV');
    expect(emLista(['CRLV', 'seguro APP/RC', 'licença de fretamento'])).toBe(
      'CRLV, seguro APP/RC e licença de fretamento',
    );
  });

  it('CA-9: quadro do parado, do mais antigo para o mais novo', () => {
    expect(
      quadroDoOnibus({
        indisponivel: true,
        vencidos: [{ tipo: 'Licença de fretamento', validade: '2026-09-30' }],
        semData: [],
      }),
    ).toEqual({
      tom: 'parado',
      texto:
        'Parado por documento vencido: licença de fretamento (venceu em 30/09/2026). Não pode entrar na escala.',
    });
    expect(
      quadroDoOnibus({
        indisponivel: true,
        vencidos: [
          { tipo: 'Licença de fretamento', validade: '2026-09-30' },
          { tipo: 'CRLV', validade: '2026-10-01' },
        ],
        semData: [],
      }).texto,
    ).toBe(
      'Parado por documento vencido: licença de fretamento (venceu em 30/09/2026) e CRLV (venceu em 01/10/2026). Não pode entrar na escala.',
    );
  });

  it('CA-7 e CA-9: quadro com obrigatório sem data e quadro neutro', () => {
    expect(
      quadroDoOnibus({
        indisponivel: false,
        vencidos: [],
        semData: ['CRLV', 'Seguro APP/RC', 'Licença de fretamento', 'Aferição do cronotacógrafo'],
      }),
    ).toEqual({
      tom: 'aviso',
      texto:
        'Na frota. Falta informar a validade de: CRLV, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.',
    });
    expect(quadroDoOnibus(SITUACAO_VAZIA)).toEqual({
      tom: 'neutro',
      texto:
        'Na frota, com os documentos obrigatórios em dia e fora da oficina.',
    });
  });

  it('RN-12: nota da linha da lista', () => {
    expect(notaDoParado(SITUACAO_VAZIA)).toBe('');
    expect(
      notaDoParado({
        indisponivel: true,
        vencidos: [{ tipo: 'Licença de fretamento', validade: '2026-09-30' }],
        semData: [],
      }),
    ).toBe('licença de fretamento venceu em 30/09');
  });

  it('037a RN-3: nota da lista de ônibus, "venceu há N dias" e " e mais N"', () => {
    expect(notaDoParadoHaDias(SITUACAO_VAZIA, '2026-10-06')).toBe('');
    expect(
      notaDoParadoHaDias(
        {
          indisponivel: true,
          vencidos: [{ tipo: 'Licença de fretamento', validade: '2026-09-30' }],
          semData: [],
        },
        '2026-10-06',
      ),
    ).toBe('licença de fretamento venceu há 6 dias');
    expect(
      notaDoParadoHaDias(
        {
          indisponivel: true,
          vencidos: [
            { tipo: 'CRLV', validade: '2026-10-05' },
            { tipo: 'Seguro APP/RC', validade: '2026-10-05' },
          ],
          semData: [],
        },
        '2026-10-06',
      ),
    ).toBe('CRLV venceu há 1 dia e mais 1');
  });

  it('RN-13: selo conta o que não está em dia; vermelho se algum venceu', () => {
    expect(pendentes([linha({}), linha({})])).toEqual({ quantidade: 0, vencido: false });
    expect(pendentes([linha({ situacao: 'CRITICO' }), linha({})])).toEqual({
      quantidade: 1,
      vencido: false,
    });
    expect(pendentes([linha({ situacao: 'VENCIDO' }), linha({ situacao: 'SEM_DATA' })])).toEqual({
      quantidade: 2,
      vencido: true,
    });
  });

  it('RN-20: data digitada em dd/mm/aaaa, e só datas que existem', () => {
    expect(dataDigitada('30/09/2027')).toBe('2027-09-30');
    expect(dataDigitada(' 01/04/2027 ')).toBe('2027-04-01');
    expect(dataDigitada('31/02/2027')).toBeNull();
    expect(dataDigitada('2027-09-30')).toBeNull();
    expect(dataDigitada('1/4/2027')).toBeNull();
  });

  it('hoje no fuso de São Paulo, mesmo depois das 21h', () => {
    expect(hojeEmSaoPaulo(new Date('2026-10-16T02:30:00Z'))).toBe('2026-10-15');
    expect(hojeEmSaoPaulo(new Date('2026-10-16T03:00:00Z'))).toBe('2026-10-16');
  });
});

describe('Avisos ao salvar (demanda 011a, RN-22)', () => {
  const parado = {
    indisponivel: true,
    vencidos: [{ tipo: 'Licença de fretamento', validade: '2026-09-30' }],
    semData: [],
  };

  it('CA-13: renovação que tira o ônibus de parado', () => {
    expect(
      avisoDoRegistro(
        {
          linha: linha({ tipo: 'Licença de fretamento', validade: '2027-09-30' }),
          renovacao: true,
          situacao: SITUACAO_VAZIA,
        },
        donoOnibus('b1011', '1011'),
        parado,
      ),
    ).toBe(
      'Validade de licença de fretamento atualizada para 30/09/2027. O 1011 não está mais parado por documento.',
    );
  });

  it('CA-14: renovação sem mudar a situação', () => {
    expect(
      avisoDoRegistro(
        { linha: linha({ validade: '2027-10-15' }), renovacao: true, situacao: SITUACAO_VAZIA },
        donoOnibus('b1003', '1003'),
        SITUACAO_VAZIA,
      ),
    ).toBe('Validade de seguro APP/RC atualizada para 15/10/2027.');
  });

  it('CA-15: informar, e informar uma data que já passou', () => {
    expect(
      avisoDoRegistro(
        {
          linha: linha({ tipo: 'CRLV', validade: '2027-03-10' }),
          renovacao: false,
          situacao: SITUACAO_VAZIA,
        },
        donoOnibus('b1019', '1019'),
        SITUACAO_VAZIA,
      ),
    ).toBe('Validade de CRLV informada.');
    expect(
      avisoDoRegistro(
        {
          linha: linha({ tipo: 'CRLV', validade: '2026-09-01' }),
          renovacao: false,
          situacao: {
            indisponivel: true,
            vencidos: [{ tipo: 'CRLV', validade: '2026-09-01' }],
            semData: [],
          },
        },
        donoOnibus('b1019', '1019'),
        SITUACAO_VAZIA,
      ),
    ).toBe('Validade de CRLV informada. O 1019 está parado por documento.');
  });
});

describe('Histórico do ônibus com documentos (demanda 011a, RN-29)', () => {
  function entrada(parcial: Partial<EntradaDoHistorico>): EntradaDoHistorico {
    return {
      ocorridoEm: '2026-10-06T13:00:00Z',
      autorNome: 'Marcela Bastos',
      autorAdminDoSistema: false,
      operacao: 'alteracao',
      alteracoes: [],
      motivo: null,
      ...parcial,
    };
  }

  it('CA-15: validade informada e arquivo anexado (nome protegido não aparece)', () => {
    expect(
      linhasDaEntrada(
        entrada({
          detalhe: { documento: 'CRLV', documentoId: 'd1' },
          alteracoes: [
            { campo: 'validade', antes: null, depois: '2027-03-10', sensivel: false },
            { campo: 'arquivo', antes: null, depois: null, sensivel: true },
          ],
        }),
      ),
    ).toEqual(['CRLV — validade informada: 10/03/2027', 'CRLV — arquivo anexado']);
  });

  it('CA-13 e CA-14: renovação, com e sem arquivo', () => {
    expect(
      linhasDaEntrada(
        entrada({
          detalhe: { documento: 'Licença de fretamento', documentoId: 'd2' },
          alteracoes: [
            { campo: 'validade', antes: '2026-09-30', depois: '2027-09-30', sensivel: false },
            { campo: 'arquivo', antes: null, depois: 'licenca-1011.pdf', sensivel: false },
          ],
        }),
      ),
    ).toEqual([
      'Licença de fretamento — renovação: validade 30/09/2026 → 30/09/2027',
      'Licença de fretamento — arquivo anexado',
    ]);
    expect(
      linhasDaEntrada(
        entrada({
          detalhe: { documento: 'Seguro APP/RC', documentoId: 'd3' },
          alteracoes: [
            { campo: 'validade', antes: '2026-10-15', depois: '2027-10-15', sensivel: false },
          ],
        }),
      ),
    ).toEqual(['Seguro APP/RC — renovação: validade 15/10/2026 → 15/10/2027']);
  });

  it('entradas do cadastro continuam como na 006', () => {
    expect(
      linhasDaEntrada(
        entrada({ alteracoes: [{ campo: 'lugares', antes: '44', depois: '46', sensivel: false }] }),
      ),
    ).toEqual(['Lugares: 44 → 46']);
  });
});

describe('Textos do motorista (demanda 011b)', () => {
  const vencido = {
    indisponivel: true,
    vencidos: [{ tipo: 'Exame toxicológico', validade: '2026-10-05' }],
    semData: [],
  };

  it('RN-3 e CA-4/CA-5/CA-11: quadro de estado', () => {
    expect(quadroDoMotorista(vencido)).toEqual({
      tom: 'parado',
      texto: 'Não pode dirigir por documento vencido: exame toxicológico (venceu em 05/10/2026).',
    });
    expect(
      quadroDoMotorista({
        indisponivel: true,
        vencidos: [
          { tipo: 'CNH', validade: '2026-10-01' },
          { tipo: 'Exame toxicológico', validade: '2026-10-05' },
        ],
        semData: [],
      }).texto,
    ).toBe(
      'Não pode dirigir por documento vencido: CNH (venceu em 01/10/2026) e exame toxicológico (venceu em 05/10/2026).',
    );
    expect(
      quadroDoMotorista({
        indisponivel: false,
        vencidos: [],
        semData: ['CNH', 'Curso de transporte coletivo', 'Exame toxicológico'],
      }),
    ).toEqual({
      tom: 'aviso',
      texto:
        'Pode dirigir, mas falta informar a validade de: CNH, curso de transporte coletivo e exame toxicológico.',
    });
    expect(quadroDoMotorista(SITUACAO_VAZIA)).toEqual({
      tom: 'neutro',
      texto: 'Pode dirigir: documentos obrigatórios em dia.',
    });
  });

  it('RN-6: avisos depois de salvar', () => {
    const rogerio = donoMotorista('m1', 'Rogério Campos');
    const exame = linha({ tipo: 'Exame toxicológico', validade: '2028-09-10' });
    expect(
      avisoDoRegistro(
        { linha: exame, renovacao: true, situacao: SITUACAO_VAZIA },
        rogerio,
        vencido,
      ),
    ).toBe(
      'Validade de exame toxicológico atualizada para 10/09/2028. Rogério Campos pode dirigir.',
    );
    const cnh = linha({ tipo: 'CNH', validade: '2031-10-20' });
    expect(
      avisoDoRegistro(
        { linha: cnh, renovacao: true, situacao: SITUACAO_VAZIA },
        donoMotorista('m2', 'Sabrina Silva'),
        SITUACAO_VAZIA,
      ),
    ).toBe('Validade de CNH atualizada para 20/10/2031.');
    expect(
      avisoDoRegistro(
        {
          linha: linha({ tipo: 'CNH', validade: '2026-10-01' }),
          renovacao: false,
          situacao: {
            indisponivel: true,
            vencidos: [{ tipo: 'CNH', validade: '2026-10-01' }],
            semData: [],
          },
        },
        donoMotorista('m3', 'Lívia Moreira'),
        SITUACAO_VAZIA,
      ),
    ).toBe('Validade de CNH informada. O cadastro de Lívia Moreira está como “Não pode dirigir”.');
  });

  it('RN-5 e RN-6: textos da aba e do modal', () => {
    const livia = donoMotorista('m3', 'Lívia Moreira');
    expect(livia.api).toBe('/api/motoristas/m3');
    expect(livia.doDono).toBe('de Lívia Moreira');
    expect(livia.avisoDeDataPassada).toBe(
      'Essa validade já passou: o cadastro de Lívia Moreira vai ficar como “Não pode dirigir”.',
    );
    expect(livia.semTipos).toBe(
      'Nenhum tipo de documento configurado para motoristas nesta empresa.',
    );
  });

  it('RN-9 e CA-9: entradas de documento no histórico do motorista', () => {
    expect(
      linhasDaEntradaDoMotorista({
        ocorridoEm: '2026-10-06T09:40:00Z',
        autorNome: 'Marcela Bastos',
        operacao: 'alteracao',
        motivo: null,
        detalhe: { documento: 'Exame toxicológico', documentoId: 'd1' },
        alteracoes: [
          { campo: 'validade', antes: '2026-10-05', depois: '2028-09-10', sensivel: false },
          { campo: 'arquivo', antes: null, depois: null, sensivel: true },
        ],
      }),
    ).toEqual([
      'Exame toxicológico — renovação: validade 05/10/2026 → 10/09/2028',
      'Exame toxicológico — arquivo anexado',
    ]);
  });
});
