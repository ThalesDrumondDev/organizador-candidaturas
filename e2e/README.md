# Suíte de testes Playwright — Organizador de Candidaturas

Testes de ponta a ponta da interface e testes de contrato da API, com
[Playwright](https://playwright.dev) + TypeScript.

## Como rodar

Pré-requisito: Node 22+.

```bash
cd e2e
npm ci
npx playwright install chromium   # só na primeira vez
npm test
```

Você não precisa subir o aplicativo antes: o `playwright.config.ts`
builda o frontend e o backend, sobe o app na porta **8091** com um
**banco SQLite temporário isolado** e uma **senha de teste fictícia**
(`senha-de-teste-e2e-123`), roda os testes e derruba tudo no fim.
Nenhum dado real é tocado.

Comandos úteis:

```bash
npm run test:ui     # só os testes de interface
npm run test:api    # só os testes de API
npm run report      # abre o relatório HTML da última execução
E2E_SKIP_BUILD=1 npm test   # reusa o build anterior (execuções seguintes)
```

### Testar uma instância já no ar

```bash
E2E_BASE_URL=http://127.0.0.1:8090 E2E_PASSWORD=<senha-da-instância> npm test
```

Use só em instância de teste. **Nunca** rode a suíte contra a instalação
real: os testes criam e excluem candidaturas.

## O que a suíte cobre

**Interface (`tests/ui.spec.ts`)** — no Chromium, com seletores por papel
e texto (`getByRole`/`getByLabel`), do jeito que o usuário enxerga:

- Login com senha errada mostra "Senha incorreta." e não entra
- Login correto entra e mostra o dashboard
- Cadastrar candidatura faz ela aparecer na lista
- Mudar o status pela edição atualiza o card
- Excluir (com confirmação) remove o card
- Busca encontra pelo nome e termo inexistente mostra lista vazia
- Filtro por status mostra só candidaturas daquele status

**API (`tests/api.spec.ts`)** — com o `request` do Playwright:

- Rotas protegidas sem autenticação retornam `401`
- Login com senha errada retorna `401`; `/api/health` é público
- CRUD completo autenticado (criar, listar/buscar, atualizar status,
  estatísticas, excluir)
- Payload inválido retorna `400` (empresa vazia, status inválido,
  data em formato errado e data inexistente, ex.: 30 de fevereiro)
- Transição de status não permitida retorna `422`
- Id inexistente retorna `404`; filtro de status inválido retorna `400`

## O que ela não cobre

- Conteúdo do CSV exportado (coberto pelos testes do backend em
  `backend/tests/`)
- Responsividade e regressão visual (celular/TV)
- Performance, carga, acessibilidade automatizada
- Navegadores além do Chromium
- Logout pela interface e expiração de sessão

O plano completo está em [`docs/plano-de-testes.md`](../docs/plano-de-testes.md)
e os bugs reais encontrados pela suíte em [`docs/bugs/`](../docs/bugs/).

## Relatório e depuração

Cada execução gera um relatório HTML em `e2e/playwright-report/`
(`npm run report` para abrir). Em caso de falha, trace, screenshot e
vídeo do teste ficam em `e2e/test-results/`.

No GitHub Actions (`.github/workflows/e2e.yml`), a suíte roda a cada
push na `main` e em pull requests; o relatório HTML é publicado como
artefato `playwright-report` e, se algo falhar, os traces e screenshots
como `playwright-test-results`.

## Estrutura

```
e2e/
  playwright.config.ts     baseURL por variável de ambiente, relatório, traces
  scripts/start-test-app.sh  build + banco temporário + senha de teste
  tests/
    helpers.ts             login, cadastro pela UI, dados únicos
    ui.spec.ts             fluxos do usuário no navegador
    api.spec.ts            contrato HTTP da API
```
