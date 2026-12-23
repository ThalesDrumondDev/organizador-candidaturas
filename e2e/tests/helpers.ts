import { expect, Page } from '@playwright/test';

/** Senha fictícia usada só nos testes (a mesma do start-test-app.sh / CI). */
export const TEST_PASSWORD = process.env.E2E_PASSWORD ?? 'senha-de-teste-e2e-123';

/** Nome único por execução para os testes não colidirem entre si. */
export function uniqueCompany(prefix = 'Empresa E2E'): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 100_000)}`;
}

export async function login(page: Page, password = TEST_PASSWORD): Promise<void> {
  await page.goto('/');
  await page.getByLabel('Senha de acesso').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Minhas candidaturas' })).toBeVisible();
}

export interface NewApplication {
  company: string;
  role?: string;
  portal?: string;
}

/** Cadastra uma candidatura pela UI e devolve o card dela na lista. */
export async function createApplication(page: Page, data: NewApplication) {
  await page.getByRole('button', { name: '+ Nova candidatura' }).click();
  const form = page.locator('form').filter({ has: page.getByLabel('Empresa *') });
  await form.getByLabel('Empresa *').fill(data.company);
  await form.getByLabel('Vaga *').fill(data.role ?? 'Analista de QA Júnior');
  if (data.portal) await form.getByLabel('Portal').fill(data.portal);
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Candidatura cadastrada.');
  const card = page
    .locator('article')
    .filter({ has: page.getByRole('heading', { name: data.company }) });
  await expect(card).toBeVisible();
  return card;
}
