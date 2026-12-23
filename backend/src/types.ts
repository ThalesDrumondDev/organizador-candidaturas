export const STATUSES = [
  'aplicada',
  'triagem',
  'teste',
  'entrevista',
  'proposta',
  'recusada',
  'banco_talentos',
] as const;

export type Status = (typeof STATUSES)[number];

export const WORK_MODELS = ['remoto', 'hibrido', 'presencial'] as const;
export type WorkModel = (typeof WORK_MODELS)[number];

export interface Application {
  id: number;
  company: string;
  role: string;
  link: string;
  portal: string;
  appliedAt: string;
  salaryExpectation: number | null;
  workModel: WorkModel;
  status: Status;
  nextContactAt: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ApplicationInput {
  company: string;
  role: string;
  link?: string;
  portal?: string;
  appliedAt: string;
  salaryExpectation?: number | null;
  workModel: WorkModel;
  status: Status;
  nextContactAt?: string | null;
  notes?: string;
}

/**
 * Transições permitidas entre status. Estados finais (recusada e
 * banco_talentos) podem ser reabertos para aplicada/triagem, porque uma
 * empresa pode voltar a chamar o candidato meses depois.
 */
export const STATUS_TRANSITIONS: Record<Status, Status[]> = {
  aplicada: ['aplicada', 'triagem', 'teste', 'entrevista', 'recusada', 'banco_talentos'],
  triagem: ['triagem', 'teste', 'entrevista', 'recusada', 'banco_talentos'],
  teste: ['teste', 'entrevista', 'proposta', 'recusada', 'banco_talentos'],
  entrevista: ['entrevista', 'teste', 'proposta', 'recusada', 'banco_talentos'],
  proposta: ['proposta', 'recusada', 'banco_talentos'],
  recusada: ['recusada', 'aplicada', 'triagem', 'banco_talentos'],
  banco_talentos: ['banco_talentos', 'triagem', 'teste', 'entrevista', 'recusada'],
};

export function isValidTransition(from: Status, to: Status): boolean {
  return STATUS_TRANSITIONS[from].includes(to);
}
