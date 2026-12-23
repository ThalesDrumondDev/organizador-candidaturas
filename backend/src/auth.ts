import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';

export const DEMO_PASSWORD = 'troque-esta-senha';

export interface AuthConfig {
  password: string;
  sessionSecret: string;
}

/**
 * Em produção o aplicativo recusa subir sem uma senha própria forte.
 * A senha de demonstração pública nunca pode proteger uma instalação real.
 */
export function loadAuthConfig(env: NodeJS.ProcessEnv = process.env): AuthConfig {
  const password = env.APP_PASSWORD ?? '';
  const isProduction = env.NODE_ENV === 'production';
  if (isProduction && (!password || password === DEMO_PASSWORD || password.length < 10)) {
    throw new Error(
      'APP_PASSWORD precisa estar definida com pelo menos 10 caracteres e diferente da senha de demonstração em produção.',
    );
  }
  return {
    password: password || DEMO_PASSWORD,
    sessionSecret: env.SESSION_SECRET || password || 'segredo-de-desenvolvimento',
  };
}

function sign(value: string, secret: string): string {
  return createHmac('sha256', secret).update(value).digest('hex');
}

export function createSessionToken(config: AuthConfig): string {
  const payload = Buffer.from(JSON.stringify({ sub: 'owner', iat: Date.now() })).toString(
    'base64url',
  );
  return `${payload}.${sign(payload, config.sessionSecret)}`;
}

export function isValidSessionToken(token: string | undefined, config: AuthConfig): boolean {
  if (!token) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const expected = sign(payload, config.sessionSecret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function passwordMatches(candidate: string, config: AuthConfig): boolean {
  const a = Buffer.from(candidate);
  const b = Buffer.from(config.password);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name) cookies[name] = decodeURIComponent(rest.join('='));
  }
  return cookies;
}

export function requireAuth(config: AuthConfig) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const token = parseCookies(req.headers.cookie)['session'];
    if (!isValidSessionToken(token, config)) {
      res.status(401).json({ error: 'Não autenticado. Faça login para continuar.' });
      return;
    }
    next();
  };
}
