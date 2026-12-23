import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Application, ApplicationInput, Status } from './types';

interface Row {
  id: number;
  company: string;
  role: string;
  link: string;
  portal: string;
  applied_at: string;
  salary_expectation: number | null;
  work_model: string;
  status: string;
  next_contact_at: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
}

function toApplication(row: Row): Application {
  return {
    id: row.id,
    company: row.company,
    role: row.role,
    link: row.link,
    portal: row.portal,
    appliedAt: row.applied_at,
    salaryExpectation: row.salary_expectation,
    workModel: row.work_model as Application['workModel'],
    status: row.status as Status,
    nextContactAt: row.next_contact_at,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ApplicationRepository {
  private db: DatabaseSync;

  constructor(databasePath: string) {
    if (databasePath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
    }
    this.db = new DatabaseSync(databasePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS applications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        company TEXT NOT NULL,
        role TEXT NOT NULL,
        link TEXT NOT NULL DEFAULT '',
        portal TEXT NOT NULL DEFAULT '',
        applied_at TEXT NOT NULL,
        salary_expectation REAL,
        work_model TEXT NOT NULL,
        status TEXT NOT NULL,
        next_contact_at TEXT,
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
      CREATE INDEX IF NOT EXISTS idx_applications_next_contact ON applications(next_contact_at);
    `);
  }

  list(filters: { status?: string; search?: string } = {}): Application[] {
    const clauses: string[] = [];
    const params: string[] = [];
    if (filters.status) {
      clauses.push('status = ?');
      params.push(filters.status);
    }
    if (filters.search) {
      clauses.push('(company LIKE ? OR role LIKE ? OR portal LIKE ?)');
      const term = `%${filters.search}%`;
      params.push(term, term, term);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM applications ${where} ORDER BY applied_at DESC, id DESC`)
      .all(...params) as unknown as Row[];
    return rows.map(toApplication);
  }

  getById(id: number): Application | null {
    const row = this.db.prepare('SELECT * FROM applications WHERE id = ?').get(id) as
      | Row
      | undefined;
    return row ? toApplication(row) : null;
  }

  create(input: ApplicationInput): Application {
    const result = this.db
      .prepare(
        `INSERT INTO applications
           (company, role, link, portal, applied_at, salary_expectation, work_model, status, next_contact_at, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.company,
        input.role,
        input.link ?? '',
        input.portal ?? '',
        input.appliedAt,
        input.salaryExpectation ?? null,
        input.workModel,
        input.status,
        input.nextContactAt ?? null,
        input.notes ?? '',
      );
    return this.getById(Number(result.lastInsertRowid)) as Application;
  }

  update(id: number, input: ApplicationInput): Application | null {
    const result = this.db
      .prepare(
        `UPDATE applications SET
           company = ?, role = ?, link = ?, portal = ?, applied_at = ?,
           salary_expectation = ?, work_model = ?, status = ?,
           next_contact_at = ?, notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
      )
      .run(
        input.company,
        input.role,
        input.link ?? '',
        input.portal ?? '',
        input.appliedAt,
        input.salaryExpectation ?? null,
        input.workModel,
        input.status,
        input.nextContactAt ?? null,
        input.notes ?? '',
        id,
      );
    return result.changes > 0 ? this.getById(id) : null;
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM applications WHERE id = ?').run(id);
    return result.changes > 0;
  }

  count(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS total FROM applications').get() as {
      total: number;
    };
    return row.total;
  }

  stats(today: string): {
    total: number;
    byStatus: Record<string, number>;
    thisWeek: number;
    followUpsDue: number;
  } {
    const byStatusRows = this.db
      .prepare('SELECT status, COUNT(*) AS total FROM applications GROUP BY status')
      .all() as unknown as Array<{ status: string; total: number }>;
    const byStatus: Record<string, number> = {};
    for (const row of byStatusRows) byStatus[row.status] = row.total;

    const weekRow = this.db
      .prepare(
        `SELECT COUNT(*) AS total FROM applications
         WHERE applied_at >= date(?, '-6 days') AND applied_at <= date(?)`,
      )
      .get(today, today) as { total: number };

    const followRow = this.db
      .prepare(
        `SELECT COUNT(*) AS total FROM applications
         WHERE next_contact_at IS NOT NULL AND next_contact_at <= date(?)
           AND status NOT IN ('recusada', 'banco_talentos', 'proposta')`,
      )
      .get(today) as { total: number };

    return {
      total: this.count(),
      byStatus,
      thisWeek: weekRow.total,
      followUpsDue: followRow.total,
    };
  }

  seedDemoIfEmpty(): void {
    if (this.count() > 0) return;
    // Dados 100% fictícios, só para demonstrar a interface.
    const demo: ApplicationInput[] = [
      {
        company: 'Empresa Exemplo Alfa',
        role: 'Desenvolvedor Frontend Júnior',
        link: 'https://example.com/vagas/frontend-junior',
        portal: 'Portal Exemplo',
        appliedAt: '2026-01-05',
        salaryExpectation: 3500,
        workModel: 'remoto',
        status: 'triagem',
        nextContactAt: '2026-01-12',
        notes: 'Exemplo fictício de candidatura em triagem.',
      },
      {
        company: 'Empresa Exemplo Beta',
        role: 'Analista de QA Júnior',
        link: 'https://example.com/vagas/qa-junior',
        portal: 'Portal Exemplo',
        appliedAt: '2026-01-06',
        salaryExpectation: 3500,
        workModel: 'remoto',
        status: 'teste',
        nextContactAt: '2026-01-10',
        notes: 'Exemplo fictício aguardando teste técnico.',
      },
      {
        company: 'Empresa Exemplo Gama',
        role: 'Desenvolvedor Backend Júnior',
        link: '',
        portal: 'Site da empresa',
        appliedAt: '2025-12-20',
        salaryExpectation: null,
        workModel: 'hibrido',
        status: 'banco_talentos',
        nextContactAt: null,
        notes: 'Exemplo fictício em banco de talentos.',
      },
    ];
    for (const item of demo) this.create(item);
  }
}
