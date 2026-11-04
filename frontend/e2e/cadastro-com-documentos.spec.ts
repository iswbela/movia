import { Page, expect, test } from './fixtures';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrarNaIpe(page: Page) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill('equipe.movia@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  const empresas = page.getByRole('dialog', { name: 'Selecione o cliente' });
  await empresas.getByText('Viação Ipê Dourado').click();
  await empresas.getByRole('button', { name: 'Acessar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
  await page.getByRole('link', { name: 'Ônibus', exact: true }).click();
  await expect(page).toHaveURL(/\/onibus$/);
}

/** Prefixo, placa, RENAVAM (com o verificador certo) e chassi que não se repetem entre execuções. */
function identidadeNova() {
  const letras = 'ABCDEFGHJKLMNPRSTUVWXYZ';
  const letra = () => letras[Math.floor(Math.random() * letras.length)];
  const digito = () => String(Math.floor(Math.random() * 10));
  // Dois zeros à esquerda e o terceiro dígito nunca zero: sem os zeros, o RENAVAM digitado fica com 9 dígitos.
  const dez = Array.from({ length: 10 }, (_, i) =>
    i < 2 ? '0' : i === 2 ? String(1 + Math.floor(Math.random() * 9)) : digito(),
  ).join('');
  const soma = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2].reduce((t, p, i) => t + Number(dez[i]) * p, 0);
  const resto = (soma * 10) % 11;
  const renavam = dez + String(resto === 10 ? 0 : resto);
  return {
    prefixo: `CRL-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    placa: `${letra()}${letra()}${letra()}${digito()}${letra()}${digito()}${digito()}`,
    renavam,
    chassi: `9MVTESTE${Array.from({ length: 9 }, digito).join('')}`,
  };
}

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

test('011c CA-5, CA-6, CA-1, CA-2 e CA-10: cadastra com RENAVAM, chassi e o CRLV; mostra; corrige a validade', async ({
  page,
}) => {
  const { prefixo, placa, renavam, chassi } = identidadeNova();
  await entrarNaIpe(page);

  await page.getByRole('button', { name: 'Novo ônibus' }).first().click();
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('button', { name: '1. Dados' })).toBeVisible();
  await expect(painel.getByRole('button', { name: '2. Documentos' })).toBeVisible();
  await painel.getByRole('textbox', { name: /^Prefixo/ }).fill(prefixo);
  await painel.getByRole('textbox', { name: /^Placa/ }).fill(placa);
  await painel.getByRole('textbox', { name: /^Modelo/ }).fill('Volare W9 Fly');
  await painel.getByRole('textbox', { name: /^Ano/ }).fill('2025');
  await painel.getByRole('textbox', { name: /^Lugares/ }).fill('30');
  await painel.getByRole('button', { name: 'Continuar' }).click();

  // Passo Documentos
  await expect(painel).toContainText('Do CRLV');
  await expect(painel).toContainText('4 documentos sem data — pode completar depois.');
  await painel
    .getByRole('textbox', { name: 'RENAVAM', exact: true })
    .fill(renavam.replace(/^0+/, ''));
  await painel.getByRole('textbox', { name: 'Chassi', exact: true }).fill(chassi.toLowerCase());
  await painel.getByRole('textbox', { name: 'Validade de CRLV' }).fill('10/03/2027');
  await painel
    .getByLabel('Arquivo de CRLV')
    .setInputFiles({ name: 'crlv-novo.pdf', mimeType: 'application/pdf', buffer: PDF });
  // 037c, RN-10: o botão vira "✓ arquivo anexado", com o nome do arquivo abaixo.
  await expect(painel.getByRole('button', { name: 'Trocar arquivo de CRLV (crlv-novo.pdf)' })).toHaveText(
    '✓ arquivo anexado',
  );
  await expect(painel).toContainText('crlv-novo.pdf');
  await expect(painel).toContainText('3 documentos sem data — pode completar depois.');
  await painel.getByRole('button', { name: 'Salvar ônibus' }).click();

  const aviso = page.getByRole('status');
  await expect(aviso).toContainText(`O ${prefixo} foi cadastrado.`);
  await aviso.getByRole('button', { name: 'Ver ficha' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(prefixo);

  // CA-1 e CA-2: mascarados, e "Mostrar" traz o valor completo
  const dados = page.locator('.dados');
  await expect(dados).toContainText(`*******${renavam.slice(7)}`);
  await expect(dados).toContainText(`${chassi.slice(0, 3)}********${chassi.slice(11)}`);
  await page.getByRole('button', { name: 'Mostrar RENAVAM' }).click();
  await expect(dados).toContainText(renavam);
  await page.getByRole('button', { name: 'Ocultar RENAVAM' }).click();
  await expect(dados).not.toContainText(renavam);

  // CA-6: o histórico tem o cadastro e o CRLV, sem valores nem nome de arquivo
  const historico = page.locator('.historico');
  await expect(historico).toContainText('Cadastrou o ônibus');
  await expect(historico).toContainText('CRLV — validade informada: 10/03/2027');
  await expect(historico).toContainText('CRLV — arquivo anexado');
  await expect(historico).not.toContainText('crlv-novo.pdf');

  // CA-10: corrigir a validade no editar é uma correção, não uma renovação
  await page.getByRole('button', { name: 'Editar' }).click();
  await painel.getByRole('button', { name: 'Continuar' }).click();
  await expect(painel.getByRole('textbox', { name: 'RENAVAM', exact: true })).toHaveValue(
    `*******${renavam.slice(7)}`,
  );
  await expect(painel).toContainText('Arquivo protegido');
  await painel.getByRole('textbox', { name: 'Validade de CRLV' }).fill('10/03/2028');
  await painel.getByRole('button', { name: 'Salvar alterações' }).click();
  await expect(aviso).toContainText(
    `Alterações do ${prefixo} salvas e registradas no histórico (1 mudança).`,
  );
  await expect(historico).toContainText('CRLV — validade: 10/03/2027 → 10/03/2028');
});
