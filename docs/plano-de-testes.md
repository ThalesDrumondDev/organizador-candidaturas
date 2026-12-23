# Plano de testes — Organizador de Candidaturas

## Objetivo

Garantir que os fluxos que o usuário usa todo dia (entrar, cadastrar,
acompanhar status, buscar, excluir) e o contrato da API continuem
funcionando a cada mudança, sem depender de teste manual repetitivo.

## Escopo

**Dentro:**

- Autenticação: login certo, login errado, rotas protegidas sem sessão
- CRUD de candidaturas pela interface e pela API
- Regras de negócio: transições de status permitidas e proibidas,
  validação de payload (obrigatórios, formato, data existente)
- Busca por texto e filtro por status
- Estatísticas do dashboard (contrato da API)
- Health check público

**Fora (por enquanto):**

- Exportação CSV em profundidade (só o 401 sem autenticação é coberto;
  o conteúdo já é coberto pelos testes unitários do backend)
- Responsividade visual (celular/TV) e regressão visual por screenshot
- Performance, carga e acessibilidade automatizada (axe)
- Outros navegadores além do Chromium
- Logout pela interface e expiração de sessão

## Estratégia

Três camadas, da mais barata para a mais cara:

| Camada | Ferramenta | Onde | O que prova |
| --- | --- | --- | --- |
| Unitária/integração do backend | `node:test` | `backend/tests/` | Regras, validação, CSV, seed, recusa de senha fraca em produção |
| API (contrato HTTP) | Playwright `request` | `e2e/tests/api.spec.ts` | Status codes e mensagens que o frontend consome |
| E2E de interface | Playwright (Chromium) | `e2e/tests/ui.spec.ts` | Fluxo real do usuário no navegador |

Princípios:

- **Seletores por papel e texto** (`getByRole`, `getByLabel`), como um
  usuário (e um leitor de tela) enxerga a página. Nada de classe CSS
  frágil. Se faltar acessibilidade, corrige-se o frontend, não o teste.
- **Dados únicos por teste** (nome de empresa com sufixo aleatório), para
  os testes rodarem em qualquer ordem e em paralelo sem colidir.
- **Ambiente descartável**: cada execução sobe o app com banco SQLite
  temporário e senha fictícia. Teste nunca toca dado real.
- **Bug encontrado vira teste de regressão** e, se for real, um bug
  report em `docs/bugs/`.

## Ambiente

- Local: `cd e2e && npm ci && npx playwright install chromium && npm test`
  (o Playwright builda e sobe o app sozinho na porta 8091)
- CI: GitHub Actions (`.github/workflows/e2e.yml`) a cada push na `main`
  e em pull requests, com relatório HTML publicado como artefato
- Em falha: trace, screenshot e vídeo ficam em `e2e/test-results/`
  (no CI, como artefato `playwright-test-results`)

## Critérios de saída

- 100% dos testes passando localmente e no CI
- Nenhum bug de severidade alta aberto
- Relatório HTML gerado e revisável

## Riscos conhecidos

- O build do Angular dentro da suíte deixa a primeira execução lenta
  (~1 min). Mitigação: `E2E_SKIP_BUILD=1` para reusar o build local.
- Um único usuário/senha: testes de permissão multiusuário não se aplicam.
- SQLite em arquivo temporário não prova comportamento sob concorrência.
