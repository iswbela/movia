import { chassiNormalizado, renavamNormalizado } from './crlv';

describe('RENAVAM e chassi (demanda 011c, RN-2)', () => {
  it('RENAVAM: 9 a 11 dígitos, com pontuação, completado com zeros e com o verificador certo', () => {
    expect(renavamNormalizado('123456789')).toBe('00123456789');
    expect(renavamNormalizado('00987654322')).toBe('00987654322');
    expect(renavamNormalizado('0000001009-0')).toBe('00000010090');
    expect(renavamNormalizado('00123456780')).toBeNull();
    expect(renavamNormalizado('11111111111')).toBeNull();
    expect(renavamNormalizado('1234')).toBeNull();
  });

  it('chassi: 17 letras e números, sem I, O e Q, em maiúsculas', () => {
    expect(chassiNormalizado('9mvteste202500019')).toBe('9MVTESTE202500019');
    expect(chassiNormalizado('9MV TESTE 2025 00019')).toBe('9MVTESTE202500019');
    expect(chassiNormalizado('9MVTESTE20250001')).toBeNull();
    expect(chassiNormalizado('9MVTESTI202500019')).toBeNull();
  });
});
