import { expect, test } from '@playwright/test';
import { createApplication, login, uniqueCompany } from './helpers';

test.describe('UI — autenticação', () => {
  test('login com senha errada mostra erro e não entra', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('Senha de acesso').fill('senha-errada-123');
    await page.getByRole('button', { name: 'Entrar' }).click();

    await expect(page.getByRole('alert')).toHaveText('Senha incorreta.');
    await expect(page.getByRole('heading', { name: 'Minhas candidaturas' })).toBeHidden();
  });

  test('login correto entra e mostra o dashboard', async ({ page }) => {
    await login(page);

    await expect(page.getByLabel('Resumo das candidaturas')).toBeVisible();
    await expect(page.getByRole('button', { name: '+ Nova candidatura' })).toBeVisible();
  });
});

test.describe('UI — candidaturas', () => {
  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('cadastrar candidatura faz ela aparecer na lista', async ({ page }) => {
    const company = uniqueCompany();
    const card = await createApplication(page, { company, portal: 'Gupy' });

    await expect(card.getByText('Analista de QA Júnior')).toBeVisible();
    await expect(card.getByText('Aplicada', { exact: true })).toBeVisible();
    await expect(card.getByText('Gupy')).toBeVisible();
  });

  test('mudar o status pela edição atualiza o card', async ({ page }) => {
    const company = uniqueCompany();
    const card = await createApplication(page, { company });

    await card.getByRole('button', { name: `Editar candidatura de ${company}` }).click();
    const form = page.locator('form').filter({ has: page.getByLabel('Empresa *') });
    await expect(page.getByRole('heading', { name: 'Editar candidatura' })).toBeVisible();
    await form.getByLabel('Status').selectOption('triagem');
    await form.getByRole('button', { name: 'Salvar' }).click();

    await expect(page.getByRole('alert')).toHaveText('Candidatura atualizada.');
    await expect(card.getByText('Triagem', { exact: true })).toBeVisible();
  });

  test('excluir candidatura remove o card da lista', async ({ page }) => {
    const company = uniqueCompany();
    const card = await createApplication(page, { company });

    page.once('dialog', (dialog) => {
      expect(dialog.message()).toContain(company);
      return dialog.accept();
    });
    await card.getByRole('button', { name: `Excluir candidatura de ${company}` }).click();

    await expect(page.getByRole('alert')).toHaveText('Candidatura excluída.');
    await expect(page.getByRole('heading', { name: company })).toBeHidden();
  });

  test('busca encontra a candidatura e termo inexistente não encontra nada', async ({ page }) => {
    const company = uniqueCompany('Busca E2E');
    await createApplication(page, { company });

    const search = page.getByLabel('Buscar');
    await search.fill(company);
    await expect(page.getByRole('heading', { name: company })).toBeVisible();

    await search.fill('empresa-que-nao-existe-xyz');
    await expect(page.getByRole('heading', { name: company })).toBeHidden();
    await expect(page.getByText(/Nenhuma candidatura por aqui/)).toBeVisible();
  });

  test('filtro por status mostra só candidaturas daquele status', async ({ page }) => {
    const company = uniqueCompany('Filtro E2E');
    await createApplication(page, { company }); // nasce como "aplicada"

    const filter = page.locator('label').filter({ hasText: 'Status' }).locator('select').first();
    await filter.selectOption('triagem');
    await expect(page.getByRole('heading', { name: company })).toBeHidden();

    await filter.selectOption('aplicada');
    await expect(page.getByRole('heading', { name: company })).toBeVisible();
  });
});
