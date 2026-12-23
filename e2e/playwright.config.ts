import { defineConfig, devices } from '@playwright/test';

/**
 * Suíte E2E + API do Organizador de Candidaturas.
 *
 * Por padrão o Playwright sobe o próprio app (build + banco temporário
 * isolado + senha de teste fictícia) via scripts/start-test-app.sh.
 * Para testar uma instância já no ar, defina E2E_BASE_URL e
 * E2E_PASSWORD (nunca use a senha real de produção).
 */
const PORT = process.env.E2E_PORT ?? '8091';
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: process.env.CI ? 1 : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'bash scripts/start-test-app.sh',
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 240_000,
        stdout: 'pipe',
        stderr: 'pipe',
      },
});
