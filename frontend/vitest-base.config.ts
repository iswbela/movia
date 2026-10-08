import { defineConfig } from 'vitest/config';

// O primeiro teste de cada arquivo compila os componentes; em máquina ocupada passa dos 5 s padrão.
export default defineConfig({
  test: {
    testTimeout: 15_000,
  },
});
