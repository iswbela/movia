import { Page, expect, test } from '@playwright/test';

// A entrada carrega o Início, que junta todos os módulos: numa máquina ocupada passa de 10 s.
const ENTRADA = 30_000;

/**
 * Demanda 014c. O primeiro teste cadastra um cliente e um contrato vigente novos, que mudam as contagens da
 * massa (5 contratos, os clientes do Financeiro): por isso o arquivo tem o nome que o faz rodar por último.
 */
const SENHA = process.env['MOVIA_SEED_SENHA'] ?? '';

async function entrar(page: Page, email: string) {
  await page.goto('/entrar');
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(SENHA);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/inicio$/, { timeout: ENTRADA });
}

/** Um CNPJ fictício com os dígitos verificadores certos, diferente a cada execução. */
function cnpjNovo(): string {
  const base = Array.from({ length: 8 }, () => Math.floor(Math.random() * 10)).concat([0, 0, 0, 1]);
  const dv = (d: number[]) => {
    let soma = 0;
    let peso = d.length - 7;
    for (const n of d) {
      soma += n * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  const com1 = [...base, dv(base)];
  return [...com1, dv(com1)].join('');
}

/** aaaa-mm-dd em São Paulo, daqui a {dias} dias. */
function dia(dias: number): string {
  const d = new Date(Date.now() + dias * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
}

const br = (iso: string) => iso.split('-').reverse().join('/');

test('014c CA-3, CA-8, CA-15 e CA-17: a administrativa cadastra o cliente e o contrato, encerra e cancela o encerramento', async ({
  page,
}) => {
  const sufixo = Date.now().toString(36).toUpperCase().slice(-5);
  const cliente = `Cerâmica Horizonte ${sufixo}`;
  const numero = `CT-E2E-${sufixo}`;
  await entrar(page, 'patricia.moura@exemplo.com.br');
  await page.goto('/clientes');

  await page.getByRole('button', { name: 'Novo cliente' }).click();
  const painel = page.getByRole('dialog');
  await expect(painel.getByRole('heading', { name: 'Novo cliente' })).toBeVisible();
  await painel.getByLabel('Nome', { exact: true }).fill(cliente);
  await painel.getByLabel('CNPJ').fill(cnpjNovo());
  await painel.getByLabel('Cidade').fill('Pará de Minas/MG');
  await painel.getByLabel('Nome do contato').fill('Joana Prado');
  await painel.getByLabel('Cargo').fill('RH');
  await painel.getByLabel('Telefone').fill('37900001111');
  await painel.getByRole('button', { name: 'Salvar cliente' }).click();
  await expect(painel).toContainText(`Cliente ${cliente} cadastrado.`);
  await painel.getByRole('button', { name: 'Cadastrar um contrato para este cliente' }).click();

  const contrato = page.getByRole('dialog');
  await expect(contrato.getByRole('heading', { name: 'Novo contrato' })).toBeVisible();
  await expect(contrato.getByLabel('Cliente')).toHaveValue(/.+/);
  await contrato.getByLabel('Número').fill(numero);
  const inicio = dia(0);
  const fim = dia(365);
  await contrato.getByLabel('Início da vigência').fill(inicio);
  await contrato.getByLabel('Fim da vigência').fill(fim);
  for (const d of ['segunda', 'terça', 'quarta', 'quinta', 'sexta']) {
    await contrato.getByRole('button', { name: d, exact: true }).click();
  }
  await expect(contrato).toContainText('segunda a sexta');
  await contrato.getByLabel('Código do turno 1').fill('1º');
  await contrato.getByLabel('Início do turno 1').fill('06:00');
  await contrato.getByLabel('Fim do turno 1').fill('15:00');
  await contrato.getByRole('button', { name: 'Incluir turno' }).click();
  await contrato.getByLabel('Código do turno 2').fill('2º');
  await contrato.getByLabel('Início do turno 2').fill('15:00');
  await contrato.getByLabel('Fim do turno 2').fill('00:00');
  await expect(contrato).toContainText('termina no dia seguinte');
  await contrato.getByRole('button', { name: 'Continuar' }).click();

  await contrato.getByRole('button', { name: 'Fixo mensal por veículo' }).click();
  await contrato.getByLabel('Quantidade contratada').fill('2');
  await contrato.getByLabel('Valor mensal por veículo (R$)').fill('41000');
  await contrato.getByLabel('Glosa por viagem não realizada (R$)').fill('500');
  await contrato.getByLabel('Tolerância de atraso (min)').fill('10');
  await contrato.getByRole('button', { name: 'Continuar' }).click();
  await contrato.getByRole('button', { name: 'IPCA' }).click();
  await contrato.getByLabel('Data-base (dd/mm)').fill('01/11');
  await contrato.getByRole('button', { name: 'Salvar contrato' }).click();
  await expect(contrato).toHaveCount(0);

  const linha = page.locator('tbody tr', { hasText: numero });
  await expect(linha).toContainText(cliente);
  await expect(linha).toContainText('Vigente');
  await expect(page.locator('tbody tr.sem-contrato', { hasText: cliente })).toHaveCount(0);
  await linha.click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(numero);
  const dados = page.locator('.cartao.principal');
  await expect(dados).toContainText('2 ônibus × R$ 41.000,00');
  await expect(dados).toContainText('sem glosa');

  // Encerrar (RN-15) e cancelar o encerramento (RN-16).
  const encerramento = dia(30);
  await page.getByRole('button', { name: 'Encerrar contrato' }).click();
  const modal = page.getByRole('dialog');
  await expect(modal).toContainText('Depois dessa data, o Movia não gera mais viagens para este contrato.');
  await modal.getByLabel('Data de encerramento').fill(encerramento);
  await modal.getByLabel('Motivo').fill('Cliente trocou de fornecedor');
  await modal.getByRole('button', { name: 'Encerrar contrato' }).click();
  await expect(page.locator('main div.topo')).toContainText(`Vigente · encerra em ${br(encerramento)}`);

  await page.getByRole('button', { name: 'Histórico' }).click();
  await expect(page).toHaveURL(/aba=historico/);
  await expect(dados).toContainText(`Encerrou o contrato em ${br(encerramento)} · Cliente trocou de fornecedor`);
  await expect(dados).toContainText('Incluiu o turno 2º 15:00–00:00');

  await page.getByRole('button', { name: 'Cancelar encerramento' }).click();
  await page.getByRole('dialog').getByLabel('Motivo').fill('Cliente renovou');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar encerramento' }).click();
  await expect(page.locator('.topo .situacao')).toHaveText('Vigente');
  await expect(dados).toContainText('Cancelou o encerramento · Cliente renovou');
});

test('014c CA-18: o tráfego vê a lista e a ficha sem "Novo cliente", "Editar" nem Histórico', async ({ page }) => {
  await entrar(page, 'julio.ramos@exemplo.com.br');
  await page.goto('/clientes');
  await expect(page.locator('tbody tr', { hasText: 'CT-2024-007' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Novo cliente' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Novo contrato' })).toHaveCount(0);
  await page.locator('tbody tr', { hasText: 'CT-2024-007' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('CT-2024-007');
  await expect(page.getByRole('button', { name: 'Editar contrato' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Histórico' })).toHaveCount(0);
});

test('014c CA-1: a ficha do CT-2025-009 mostra 1 micro e 1 van do seed convertido', async ({ page }) => {
  await entrar(page, 'diretor.lessa@exemplo.com.br');
  await page.goto('/clientes');
  await page.locator('tbody tr', { hasText: 'CT-2025-009' }).click();
  const dados = page.locator('.cartao.principal');
  await expect(dados).toContainText('1 micro × R$ 13.800,00 · 1 van × R$ 10.400,00');
  await expect(dados).toContainText('Tipos aceitos: micro ou van');
  await page.goto('/clientes');
  await page.locator('tbody tr', { hasText: 'CT-2024-007' }).click();
  await expect(dados).toContainText('4 ônibus × R$ 58.500,00');
  await expect(dados).toContainText('Todos os dias');
});
