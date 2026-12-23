import express, { Express, Request, Response } from 'express';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  AuthConfig,
  createSessionToken,
  loadAuthConfig,
  passwordMatches,
  requireAuth,
} from './auth';
import { ApplicationRepository } from './db';
import {
  ApplicationInput,
  STATUSES,
  Status,
  WORK_MODELS,
  WorkModel,
  isValidTransition,
} from './types';

export interface AppOptions {
  repository?: ApplicationRepository;
  auth?: AuthConfig;
  publicDir?: string;
}

function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // Date.parse aceita datas inexistentes rolando para o mês seguinte
  // (ex.: 2026-02-30 vira 2026-03-02); conferir a ida e volta rejeita isso.
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function parseInput(body: Record<string, unknown>): { input?: ApplicationInput; error?: string } {
  const company = typeof body.company === 'string' ? body.company.trim() : '';
  const role = typeof body.role === 'string' ? body.role.trim() : '';
  if (!company) return { error: 'Empresa é obrigatória.' };
  if (!role) return { error: 'Vaga é obrigatória.' };
  if (!isValidDate(body.appliedAt)) return { error: 'Data da candidatura inválida (use AAAA-MM-DD).' };
  if (!WORK_MODELS.includes(body.workModel as WorkModel)) {
    return { error: 'Modelo de trabalho inválido.' };
  }
  if (!STATUSES.includes(body.status as Status)) return { error: 'Status inválido.' };
  if (
    body.nextContactAt !== undefined &&
    body.nextContactAt !== null &&
    body.nextContactAt !== '' &&
    !isValidDate(body.nextContactAt)
  ) {
    return { error: 'Data de próximo contato inválida (use AAAA-MM-DD).' };
  }
  const salary =
    body.salaryExpectation === undefined || body.salaryExpectation === null || body.salaryExpectation === ''
      ? null
      : Number(body.salaryExpectation);
  if (salary !== null && (Number.isNaN(salary) || salary < 0)) {
    return { error: 'Pretensão salarial inválida.' };
  }
  const link = typeof body.link === 'string' ? body.link.trim() : '';
  if (link && !/^https?:\/\//i.test(link)) return { error: 'Link da vaga deve começar com http:// ou https://.' };

  return {
    input: {
      company,
      role,
      link,
      portal: typeof body.portal === 'string' ? body.portal.trim() : '',
      appliedAt: body.appliedAt,
      salaryExpectation: salary,
      workModel: body.workModel as WorkModel,
      status: body.status as Status,
      nextContactAt: (body.nextContactAt as string) || null,
      notes: typeof body.notes === 'string' ? body.notes.trim() : '',
    },
  };
}

function csvCell(value: string | number | null): string {
  const text = value === null ? '' : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export function createApp(options: AppOptions = {}): Express {
  const repository =
    options.repository ??
    new ApplicationRepository(process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'candidaturas.db'));
  const auth = options.auth ?? loadAuthConfig();
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'organizador-candidaturas' });
  });

  app.post('/api/login', (req: Request, res: Response) => {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!passwordMatches(password, auth)) {
      res.status(401).json({ error: 'Senha incorreta.' });
      return;
    }
    const token = createSessionToken(auth);
    res.setHeader(
      'Set-Cookie',
      `session=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${60 * 60 * 24 * 30}`,
    );
    res.json({ ok: true });
  });

  app.post('/api/logout', (_req: Request, res: Response) => {
    res.setHeader('Set-Cookie', 'session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
    res.json({ ok: true });
  });

  app.use('/api', requireAuth(auth));

  app.get('/api/applications', (req: Request, res: Response) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    if (status && !STATUSES.includes(status as Status)) {
      res.status(400).json({ error: 'Status inválido.' });
      return;
    }
    res.json(repository.list({ status, search }));
  });

  app.post('/api/applications', (req: Request, res: Response) => {
    const { input, error } = parseInput(req.body ?? {});
    if (error || !input) {
      res.status(400).json({ error });
      return;
    }
    res.status(201).json(repository.create(input));
  });

  app.put('/api/applications/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const existing = repository.getById(id);
    if (!existing) {
      res.status(404).json({ error: 'Candidatura não encontrada.' });
      return;
    }
    const { input, error } = parseInput(req.body ?? {});
    if (error || !input) {
      res.status(400).json({ error });
      return;
    }
    if (!isValidTransition(existing.status, input.status)) {
      res.status(422).json({
        error: `Transição de status não permitida: ${existing.status} para ${input.status}.`,
      });
      return;
    }
    res.json(repository.update(id, input));
  });

  app.delete('/api/applications/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!repository.delete(id)) {
      res.status(404).json({ error: 'Candidatura não encontrada.' });
      return;
    }
    res.status(204).send();
  });

  app.get('/api/stats', (_req: Request, res: Response) => {
    const today = new Date().toISOString().slice(0, 10);
    const stats = repository.stats(today);
    const byStatus: Record<string, number> = {};
    for (const status of STATUSES) byStatus[status] = stats.byStatus[status] ?? 0;
    res.json({ ...stats, byStatus });
  });

  app.get('/api/export.csv', (_req: Request, res: Response) => {
    const rows = repository.list();
    const header = [
      'empresa', 'vaga', 'link', 'portal', 'data_candidatura', 'pretensao_salarial',
      'modelo', 'status', 'proximo_contato', 'observacoes',
    ];
    const lines = [
      header.join(';'),
      ...rows.map((row) =>
        [
          row.company, row.role, row.link, row.portal, row.appliedAt,
          row.salaryExpectation, row.workModel, row.status, row.nextContactAt, row.notes,
        ].map(csvCell).join(';'),
      ),
    ];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="candidaturas.csv"');
    res.send('\uFEFF' + lines.join('\n'));
  });

  const publicDir = options.publicDir ?? path.join(__dirname, '..', '..', 'public');
  if (fs.existsSync(publicDir)) {
    app.use(express.static(publicDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Rota não encontrada.' });
        return;
      }
      res.sendFile(path.join(publicDir, 'index.html'));
    });
  }

  return app;
}
