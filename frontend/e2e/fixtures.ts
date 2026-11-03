import { BrowserContext, test as base } from '@playwright/test';

export * from '@playwright/test';

/** As respostas da entrada que podem sugerir a verificação em duas etapas (SCRUM-7). */
const ENTRADAS = /\/api\/sessao\/(entrar|senha|codigo)$/;

/**
 * Tira a sugestão da verificação em duas etapas (SCRUM-7) das respostas da entrada: os usuários do seed não a
 * cadastram, e a tela "Proteja sua conta" pararia todos os fluxos que não são sobre ela. O fluxo da verificação tem
 * o próprio teste (`dois-fatores-scrum-7.spec.ts`), que importa direto do Playwright.
 */
export async function semSugestaoDeDoisFatores(contexto: BrowserContext): Promise<void> {
  await contexto.route(ENTRADAS, async (rota) => {
    const resposta = await rota.fetch();
    const tipo = resposta.headers()['content-type'] ?? '';
    if (!resposta.ok() || !tipo.includes('json')) {
      await rota.fulfill({ response: resposta });
      return;
    }
    const corpo = (await resposta.json()) as Record<string, unknown>;
    await rota.fulfill({ response: resposta, json: { ...corpo, sugerirDoisFatores: false } });
  });
}

/** O `test` do Playwright, com a sugestão da verificação em duas etapas tirada em todo contexto. */
export const test = base.extend({
  context: async ({ context }, usar) => {
    await semSugestaoDeDoisFatores(context);
    await usar(context);
  },
});
