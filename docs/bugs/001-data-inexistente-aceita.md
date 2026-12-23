# Bug 001 — Data inexistente no calendário é aceita pela API

- **Severidade:** baixa
- **Encontrado em:** 2026-12-23, durante a construção da suíte Playwright
- **Status:** corrigido, com teste de regressão
- **Área:** backend, validação de entrada (`backend/src/app.ts`, `isValidDate`)

## Resumo

A API aceitava datas com formato válido mas inexistentes no calendário,
como `2026-02-30` (30 de fevereiro). A candidatura era criada com a data
errada gravada no banco.

## Como reproduzir (antes da correção)

Com o app no ar e autenticado:

```bash
curl -X POST http://127.0.0.1:8091/api/applications \
  -H 'Content-Type: application/json' \
  -b 'session=<cookie de sessão>' \
  -d '{
    "company": "Empresa Teste",
    "role": "QA Júnior",
    "appliedAt": "2026-02-30",
    "workModel": "remoto",
    "status": "aplicada"
  }'
```

**Esperado:** `400` com erro de data inválida.
**Obtido:** `201`, candidatura criada com `appliedAt: "2026-02-30"`.

## Causa raiz

A validação era:

```ts
/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
```

O `Date.parse('2026-02-30')` não falha: o JavaScript "rola" o dia
excedente para o mês seguinte e interpreta como 2 de março de 2026.
Formato certo + parse sem erro não garante que a data existe.

## Correção

Conferir a ida e volta: parsear a data e verificar se, ao formatar de
volta para `AAAA-MM-DD`, o resultado é idêntico à entrada. Se rolou para
outro dia, rejeita.

```ts
const parsed = new Date(`${value}T00:00:00.000Z`);
return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
```

A mesma validação cobre `appliedAt` e `nextContactAt`.

## Teste de regressão

`e2e/tests/api.spec.ts`, caso "payload inválido retorna 400 com
mensagem": envia `appliedAt: '2026-02-30'` e espera `400`.
