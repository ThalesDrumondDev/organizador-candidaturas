import assert from 'node:assert/strict';
import { AddressInfo } from 'node:net';
import test from 'node:test';
import { createApp } from '../src/app';
import { DEMO_PASSWORD, loadAuthConfig } from '../src/auth';
import { ApplicationRepository } from '../src/db';

async function withServer(fn: (base: string, cookie: string) => Promise<void>): Promise<void> {
  const repository = new ApplicationRepository(':memory:');
  const app = createApp({
    repository,
    auth: { password: 'senha-de-teste-forte', sessionSecret: 'segredo-de-teste' },
  });
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;
  try {
    const login = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'senha-de-teste-forte' }),
    });
    assert.equal(login.status, 200);
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
    await fn(base, cookie);
  } finally {
    server.close();
  }
}

function jsonHeaders(cookie: string): Record<string, string> {
  return { 'Content-Type': 'application/json', Cookie: cookie };
}

const validInput = {
  company: 'Empresa Exemplo',
  role: 'Desenvolvedor Frontend Júnior',
  link: 'https://example.com/vaga',
  portal: 'Portal Exemplo',
  appliedAt: '2026-01-05',
  salaryExpectation: 3500,
  workModel: 'remoto',
  status: 'aplicada',
  nextContactAt: '2026-01-12',
  notes: '',
};

test('produção recusa senha ausente, fraca ou de demonstração', () => {
  assert.throws(() => loadAuthConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv));
  assert.throws(() =>
    loadAuthConfig({ NODE_ENV: 'production', APP_PASSWORD: DEMO_PASSWORD } as NodeJS.ProcessEnv),
  );
  assert.throws(() =>
    loadAuthConfig({ NODE_ENV: 'production', APP_PASSWORD: 'curta' } as NodeJS.ProcessEnv),
  );
  const config = loadAuthConfig({
    NODE_ENV: 'production',
    APP_PASSWORD: 'uma-senha-bem-forte',
  } as NodeJS.ProcessEnv);
  assert.equal(config.password, 'uma-senha-bem-forte');
});

test('rotas de dados exigem autenticação', async () => {
  const repository = new ApplicationRepository(':memory:');
  const app = createApp({
    repository,
    auth: { password: 'senha-de-teste-forte', sessionSecret: 'segredo' },
  });
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/applications`);
    assert.equal(response.status, 401);
    const health = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(health.status, 200);
  } finally {
    server.close();
  }
});

test('CRUD completo de candidatura', async () => {
  await withServer(async (base, cookie) => {
    const created = await fetch(`${base}/api/applications`, {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify(validInput),
    });
    assert.equal(created.status, 201);
    const application = await created.json();
    assert.equal(application.company, 'Empresa Exemplo');

    const listed = await fetch(`${base}/api/applications`, { headers: { Cookie: cookie } });
    assert.equal((await listed.json()).length, 1);

    const updated = await fetch(`${base}/api/applications/${application.id}`, {
      method: 'PUT',
      headers: jsonHeaders(cookie),
      body: JSON.stringify({ ...validInput, status: 'triagem' }),
    });
    assert.equal(updated.status, 200);
    assert.equal((await updated.json()).status, 'triagem');

    const removed = await fetch(`${base}/api/applications/${application.id}`, {
      method: 'DELETE',
      headers: { Cookie: cookie },
    });
    assert.equal(removed.status, 204);

    const empty = await fetch(`${base}/api/applications`, { headers: { Cookie: cookie } });
    assert.equal((await empty.json()).length, 0);
  });
});

test('validação rejeita dados inválidos', async () => {
  await withServer(async (base, cookie) => {
    for (const body of [
      { ...validInput, company: '' },
      { ...validInput, appliedAt: '05/01/2026' },
      { ...validInput, status: 'desconhecido' },
      { ...validInput, workModel: 'lua' },
      { ...validInput, salaryExpectation: -1 },
      { ...validInput, link: 'sem-protocolo' },
    ]) {
      const response = await fetch(`${base}/api/applications`, {
        method: 'POST',
        headers: jsonHeaders(cookie),
        body: JSON.stringify(body),
      });
      assert.equal(response.status, 400);
    }
  });
});

test('transição de status inválida é recusada e reabertura é permitida', async () => {
  await withServer(async (base, cookie) => {
    const created = await fetch(`${base}/api/applications`, {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify(validInput),
    });
    const application = await created.json();

    const invalid = await fetch(`${base}/api/applications/${application.id}`, {
      method: 'PUT',
      headers: jsonHeaders(cookie),
      body: JSON.stringify({ ...validInput, status: 'proposta' }),
    });
    assert.equal(invalid.status, 422);

    const refused = await fetch(`${base}/api/applications/${application.id}`, {
      method: 'PUT',
      headers: jsonHeaders(cookie),
      body: JSON.stringify({ ...validInput, status: 'recusada' }),
    });
    assert.equal(refused.status, 200);

    const reopened = await fetch(`${base}/api/applications/${application.id}`, {
      method: 'PUT',
      headers: jsonHeaders(cookie),
      body: JSON.stringify({ ...validInput, status: 'triagem' }),
    });
    assert.equal(reopened.status, 200);
  });
});

test('filtros, estatísticas e exportação CSV', async () => {
  await withServer(async (base, cookie) => {
    await fetch(`${base}/api/applications`, {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify(validInput),
    });
    await fetch(`${base}/api/applications`, {
      method: 'POST',
      headers: jsonHeaders(cookie),
      body: JSON.stringify({
        ...validInput,
        company: 'Outra Exemplo',
        role: 'Analista de QA Júnior',
        status: 'teste',
      }),
    });

    const filtered = await fetch(`${base}/api/applications?status=teste`, {
      headers: { Cookie: cookie },
    });
    const filteredBody = await filtered.json();
    assert.equal(filteredBody.length, 1);
    assert.equal(filteredBody[0].company, 'Outra Exemplo');

    const searched = await fetch(`${base}/api/applications?search=QA`, {
      headers: { Cookie: cookie },
    });
    assert.equal((await searched.json()).length, 1);

    const stats = await fetch(`${base}/api/stats`, { headers: { Cookie: cookie } });
    const statsBody = await stats.json();
    assert.equal(statsBody.total, 2);
    assert.equal(statsBody.byStatus.aplicada, 1);
    assert.equal(statsBody.byStatus.teste, 1);

    const csv = await fetch(`${base}/api/export.csv`, { headers: { Cookie: cookie } });
    assert.equal(csv.status, 200);
    const text = await csv.text();
    assert.match(text, /empresa;vaga/);
    assert.match(text, /Empresa Exemplo/);
  });
});

test('seed de demonstração só cria dados fictícios uma vez', () => {
  const repository = new ApplicationRepository(':memory:');
  repository.seedDemoIfEmpty();
  const first = repository.count();
  assert.ok(first > 0);
  repository.seedDemoIfEmpty();
  assert.equal(repository.count(), first);
  for (const item of repository.list()) {
    assert.match(item.company, /Exemplo/);
  }
});
