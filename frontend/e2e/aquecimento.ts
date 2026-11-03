import { FullConfig, chromium } from '@playwright/test';

import { semSugestaoDeDoisFatores } from './fixtures';

/**
 * Antes do primeiro teste: entra uma vez e espera o Início abrir. O servidor de desenvolvimento
 * compila cada tela na primeira visita e o backend aquece a JVM; sem isso, o primeiro teste da
 * rodada estoura o tempo de entrada numa máquina ocupada. Não conta como teste nem muda a massa.
 */
export default async function aquecer(config: FullConfig): Promise<void> {
  const baseURL = config.projects[0]?.use.baseURL;
  const senha = process.env['MOVIA_SEED_SENHA'];
  if (!baseURL || !senha) {
    return;
  }
  const navegador = await chromium.launch({ channel: process.env['CI'] ? undefined : 'chrome' });
  try {
    const contexto = await navegador.newContext();
    await semSugestaoDeDoisFatores(contexto);
    const pagina = await contexto.newPage();
    await pagina.goto(`${baseURL}/entrar`, { timeout: 120_000 });
    await pagina.getByLabel('E-mail').fill('diretor.lessa@exemplo.com.br');
    await pagina.getByLabel('Senha', { exact: true }).fill(senha);
    await pagina.getByRole('button', { name: 'Entrar' }).click();
    await pagina.waitForURL(/\/inicio$/, { timeout: 120_000 });
  } catch {
    // Só aquece: se falhar, os testes seguem e mostram o erro de verdade.
  } finally {
    await navegador.close();
  }
}
