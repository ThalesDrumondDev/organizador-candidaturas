import { APIRequestContext, expect, request, test } from '@playwright/test';
import { TEST_PASSWORD, uniqueCompany } from './helpers';

const validPayload = (company: string) => ({
  company,
  role: 'Analista de QA Júnior',
  link: 'https://example.com/vaga',
  portal: 'Gupy',
  appliedAt: new Date().toISOString().slice(0, 10),
  salaryExpectation: 3500,
  workModel: 'remoto',
  status: 'aplicada',
  nextContactAt: null,
  notes: 'Criada pela suíte E2E',
});

async function authenticatedContext(baseURL: string): Promise<APIRequestContext> {
  const context = await request.newContext({ baseURL });
  const response = await context.post('/api/login', { data: { password: TEST_PASSWORD } });
  expect(response.status()).toBe(200);
  return context;
}

test.describe('API — autenticação', () => {
  test('sem autenticação, rotas protegidas retornam 401', async ({ request: req }) => {
    for (const path of ['/api/applications', '/api/stats', '/api/export.csv']) {
      const response = await req.get(path);
      expect(response.status(), path).toBe(401);
    }
    const post = await req.post('/api/applications', { data: validPayload(uniqueCompany()) });
    expect(post.status()).toBe(401);
  });

  test('login com senha errada retorna 401', async ({ request: req }) => {
    const response = await req.post('/api/login', { data: { password: 'senha-errada-123' } });
    expect(response.status()).toBe(401);
    expect((await response.json()).error).toBe('Senha incorreta.');
  });

  test('health é público', async ({ request: req }) => {
    const response = await req.get('/api/health');
    expect(response.status()).toBe(200);
    expect((await response.json()).ok).toBe(true);
  });
});

test.describe('API — CRUD de candidaturas', () => {
  test('CRUD completo autenticado', async ({ baseURL }) => {
    const api = await authenticatedContext(baseURL!);
    const company = uniqueCompany('API E2E');

    // Create
    const created = await api.post('/api/applications', { data: validPayload(company) });
    expect(created.status()).toBe(201);
    const application = await created.json();
    expect(application).toMatchObject({ company, status: 'aplicada', workModel: 'remoto' });
    expect(application.id).toBeGreaterThan(0);

    // Read (lista + busca)
    const list = await api.get(`/api/applications?search=${encodeURIComponent(company)}`);
    expect(list.status()).toBe(200);
    const found = await list.json();
    expect(found).toHaveLength(1);
    expect(found[0].id).toBe(application.id);

    // Update (mudança de status válida: aplicada -> triagem)
    const updated = await api.put(`/api/applications/${application.id}`, {
      data: { ...validPayload(company), status: 'triagem' },
    });
    expect(updated.status()).toBe(200);
    expect((await updated.json()).status).toBe('triagem');

    // Stats refletem o cadastro
    const stats = await api.get('/api/stats');
    expect(stats.status()).toBe(200);
    const statsBody = await stats.json();
    expect(statsBody.total).toBeGreaterThanOrEqual(1);
    expect(statsBody.byStatus).toHaveProperty('triagem');

    // Delete
    const deleted = await api.delete(`/api/applications/${application.id}`);
    expect(deleted.status()).toBe(204);

    const afterDelete = await api.get(`/api/applications?search=${encodeURIComponent(company)}`);
    expect(await afterDelete.json()).toHaveLength(0);

    await api.dispose();
  });

  test('payload inválido retorna 400 com mensagem', async ({ baseURL }) => {
    const api = await authenticatedContext(baseURL!);

    const semEmpresa = await api.post('/api/applications', {
      data: { ...validPayload(''), company: '   ' },
    });
    expect(semEmpresa.status()).toBe(400);
    expect((await semEmpresa.json()).error).toBe('Empresa é obrigatória.');

    const statusInvalido = await api.post('/api/applications', {
      data: { ...validPayload(uniqueCompany()), status: 'contratado' },
    });
    expect(statusInvalido.status()).toBe(400);
    expect((await statusInvalido.json()).error).toBe('Status inválido.');

    const dataInvalida = await api.post('/api/applications', {
      data: { ...validPayload(uniqueCompany()), appliedAt: '23/12/2026' },
    });
    expect(dataInvalida.status()).toBe(400);

    // Data com formato certo mas inexistente no calendário (30 de fevereiro).
    // Regressão do bug docs/bugs/001-data-inexistente-aceita.md
    const dataInexistente = await api.post('/api/applications', {
      data: { ...validPayload(uniqueCompany()), appliedAt: '2026-02-30' },
    });
    expect(dataInexistente.status()).toBe(400);

    await api.dispose();
  });

  test('transição de status não permitida retorna 422', async ({ baseURL }) => {
    const api = await authenticatedContext(baseURL!);
    const company = uniqueCompany('API Transição');
    const created = await api.post('/api/applications', { data: validPayload(company) });
    const { id } = await created.json();

    // aplicada -> proposta pula etapas e deve ser recusada
    const response = await api.put(`/api/applications/${id}`, {
      data: { ...validPayload(company), status: 'proposta' },
    });
    expect(response.status()).toBe(422);
    expect((await response.json()).error).toContain('Transição de status não permitida');

    await api.delete(`/api/applications/${id}`);
    await api.dispose();
  });

  test('atualizar ou excluir id inexistente retorna 404', async ({ baseURL }) => {
    const api = await authenticatedContext(baseURL!);

    const put = await api.put('/api/applications/999999999', {
      data: validPayload(uniqueCompany()),
    });
    expect(put.status()).toBe(404);

    const del = await api.delete('/api/applications/999999999');
    expect(del.status()).toBe(404);

    await api.dispose();
  });

  test('filtro por status inválido na listagem retorna 400', async ({ baseURL }) => {
    const api = await authenticatedContext(baseURL!);
    const response = await api.get('/api/applications?status=inexistente');
    expect(response.status()).toBe(400);
    await api.dispose();
  });
});
