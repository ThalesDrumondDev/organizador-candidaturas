import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';

export type Status =
  | 'aplicada' | 'triagem' | 'teste' | 'entrevista' | 'proposta' | 'recusada' | 'banco_talentos';

export interface Application {
  id: number;
  company: string;
  role: string;
  link: string;
  portal: string;
  appliedAt: string;
  salaryExpectation: number | null;
  workModel: 'remoto' | 'hibrido' | 'presencial';
  status: Status;
  nextContactAt: string | null;
  notes: string;
}

interface Stats {
  total: number;
  byStatus: Record<Status, number>;
  thisWeek: number;
  followUpsDue: number;
}

const STATUS_LABELS: Record<Status, string> = {
  aplicada: 'Aplicada',
  triagem: 'Triagem',
  teste: 'Teste',
  entrevista: 'Entrevista',
  proposta: 'Proposta',
  recusada: 'Recusada',
  banco_talentos: 'Banco de talentos',
};

function emptyForm(): Omit<Application, 'id'> {
  return {
    company: '',
    role: '',
    link: '',
    portal: '',
    appliedAt: new Date().toISOString().slice(0, 10),
    salaryExpectation: null,
    workModel: 'remoto',
    status: 'aplicada',
    nextContactAt: null,
    notes: '',
  };
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.css'],
})
export class AppComponent implements OnInit {
  authenticated = false;
  password = '';
  loginError = '';
  loading = false;
  error = '';
  success = '';

  applications: Application[] = [];
  stats: Stats | null = null;
  search = '';
  statusFilter = '';
  form: Omit<Application, 'id'> = emptyForm();
  editingId: number | null = null;
  showForm = false;

  readonly statuses = Object.keys(STATUS_LABELS) as Status[];
  readonly statusLabels = STATUS_LABELS;

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  private async request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
      ...init,
    });
    if (response.status === 401) {
      this.authenticated = false;
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || 'Algo deu errado. Tente de novo.');
    }
    return response.status === 204 ? (undefined as T) : response.json();
  }

  async login(): Promise<void> {
    this.loginError = '';
    this.loading = true;
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: this.password }),
      });
      if (!response.ok) throw new Error('Senha incorreta.');
      this.password = '';
      this.authenticated = true;
      await this.load();
    } catch (error) {
      this.loginError = error instanceof Error ? error.message : 'Não foi possível entrar.';
    } finally {
      this.loading = false;
    }
  }

  async logout(): Promise<void> {
    await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
    this.authenticated = false;
    this.applications = [];
    this.stats = null;
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const params = new URLSearchParams();
      if (this.statusFilter) params.set('status', this.statusFilter);
      if (this.search.trim()) params.set('search', this.search.trim());
      const query = params.toString() ? `?${params.toString()}` : '';
      this.applications = await this.request<Application[]>(`/api/applications${query}`);
      this.stats = await this.request<Stats>('/api/stats');
      this.authenticated = true;
    } catch (error) {
      if (this.authenticated) {
        this.error = error instanceof Error ? error.message : 'Erro ao carregar.';
      }
    } finally {
      this.loading = false;
    }
  }

  newApplication(): void {
    this.editingId = null;
    this.form = emptyForm();
    this.showForm = true;
    this.success = '';
  }

  edit(application: Application): void {
    this.editingId = application.id;
    this.form = { ...application };
    this.showForm = true;
    this.success = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancel(): void {
    this.showForm = false;
    this.editingId = null;
    this.form = emptyForm();
  }

  async save(): Promise<void> {
    this.error = '';
    this.success = '';
    try {
      if (this.editingId === null) {
        await this.request('/api/applications', {
          method: 'POST',
          body: JSON.stringify(this.form),
        });
        this.success = 'Candidatura cadastrada.';
      } else {
        await this.request(`/api/applications/${this.editingId}`, {
          method: 'PUT',
          body: JSON.stringify(this.form),
        });
        this.success = 'Candidatura atualizada.';
      }
      this.cancel();
      await this.load();
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Erro ao salvar.';
    }
  }

  async remove(application: Application): Promise<void> {
    if (!window.confirm(`Excluir a candidatura de ${application.company}?`)) return;
    try {
      await this.request(`/api/applications/${application.id}`, { method: 'DELETE' });
      this.success = 'Candidatura excluída.';
      await this.load();
    } catch (error) {
      this.error = error instanceof Error ? error.message : 'Erro ao excluir.';
    }
  }

  isFollowUpDue(application: Application): boolean {
    if (!application.nextContactAt) return false;
    if (['recusada', 'banco_talentos', 'proposta'].includes(application.status)) return false;
    return application.nextContactAt <= new Date().toISOString().slice(0, 10);
  }

  formatDate(value: string | null): string {
    if (!value) return '—';
    const [year, month, day] = value.split('-');
    return `${day}/${month}/${year}`;
  }

  formatSalary(value: number | null): string {
    if (value === null) return '—';
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  }
}
