# Organizador de Candidaturas

[![CI](https://github.com/ThalesDrumondDev/organizador-candidaturas/actions/workflows/ci.yml/badge.svg)](https://github.com/ThalesDrumondDev/organizador-candidaturas/actions/workflows/ci.yml)
[![E2E (Playwright)](https://github.com/ThalesDrumondDev/organizador-candidaturas/actions/workflows/e2e.yml/badge.svg)](https://github.com/ThalesDrumondDev/organizador-candidaturas/actions/workflows/e2e.yml)

Aplicativo web para organizar a busca de vagas: candidaturas, status de cada
processo seletivo, follow-ups e estatísticas, acessível do celular, do
computador e de telas grandes.

## Por que construí

Eu aplico em vagas todos os dias e percebi que acompanhar dezenas de processos
em planilha e memória não funciona: é fácil esquecer um follow-up, perder o
link da vaga ou não saber em que etapa cada candidatura está. Construí esta
ferramenta para gerenciar a minha própria busca, rodando no meu servidor
caseiro, e ao mesmo tempo praticar a stack que estudo: Angular, TypeScript,
Node, SQLite, Docker e CI.

## Funcionalidades

- Cadastro, edição e exclusão de candidaturas (empresa, vaga, link, portal,
  data, pretensão salarial, modelo remoto/híbrido/presencial e observações)
- Status do processo: aplicada, triagem, teste, entrevista, proposta,
  recusada e banco de talentos, com regras de transição entre eles
- Dashboard com total, candidaturas da semana, contadores por status e
  follow-ups vencidos ou para hoje
- Data de próximo contato (follow-up) com destaque visual quando vence
- Busca por empresa, vaga ou portal e filtro por status
- Exportação em CSV
- Login por senha definida em variável de ambiente
- Interface responsiva mobile-first: cards no celular, grade no computador e
  tipografia maior em telas muito grandes (TV)

## Arquitetura

```
Navegador (celular / PC / TV)
        │  rede privada (Tailscale) ou localhost
        ▼
Docker Compose ── container único
        │
        ├── Express (Node + TypeScript) serve a API e o frontend
        ├── Angular (build estático servido pelo Express)
        └── SQLite (arquivo em volume Docker)
```

- **Frontend:** Angular 19 standalone, TypeScript, CSS responsivo sem framework
- **Backend:** Node 22 + Express + TypeScript
- **Banco:** SQLite nativo do Node (`node:sqlite`), sem dependência externa
- **Testes:** `node:test` no backend (autenticação, CRUD, validação,
  transições de status, filtros, estatísticas, CSV e seed) e suíte
  **Playwright** de ponta a ponta + API em [`e2e/`](e2e/README.md)
- **CI:** GitHub Actions com testes do backend, build do frontend, build da
  imagem Docker e a suíte Playwright com relatório HTML como artefato

## Como rodar

### Com Docker (recomendado)

```bash
cp .env.example .env
# Edite o .env e defina uma APP_PASSWORD forte
docker compose up -d --build
```

Acesse `http://127.0.0.1:8090` e entre com a senha definida em `APP_PASSWORD`.

### Desenvolvimento local

Backend:

```bash
cd backend
npm ci
APP_PASSWORD=uma-senha-forte npm run build
APP_PASSWORD=uma-senha-forte SEED_DEMO=true npm start
```

Frontend (em outro terminal, com proxy para a API):

```bash
cd frontend
npm ci
npm start
```

### Testes

Backend (unitário/integração):

```bash
cd backend
npm test
```

Ponta a ponta e API, com Playwright (sobe o app sozinho, com banco
temporário isolado e senha de teste fictícia):

```bash
cd e2e
npm ci
npx playwright install chromium   # só na primeira vez
npm test
npm run report                    # relatório HTML da última execução
```

A suíte cobre login, cadastro, mudança de status, exclusão, busca e filtro
pela interface, e o contrato da API (401 sem autenticação, CRUD, 400/404/422
de validação). Plano de testes em
[`docs/plano-de-testes.md`](docs/plano-de-testes.md), detalhes em
[`e2e/README.md`](e2e/README.md) e bugs reais encontrados em
[`docs/bugs/`](docs/bugs/).

## Variáveis de ambiente

| Variável | Descrição | Padrão |
| --- | --- | --- |
| `APP_PASSWORD` | Senha de acesso ao aplicativo. **Obrigatória em produção**, com pelo menos 10 caracteres | — |
| `SESSION_SECRET` | Segredo usado para assinar o cookie de sessão | usa `APP_PASSWORD` |
| `SEED_DEMO` | `true` cria candidaturas fictícias de demonstração se o banco estiver vazio | `false` |
| `APP_PORT` | Porta publicada no host | `8090` |
| `BIND_IP` | IP do host onde a porta escuta. Use `127.0.0.1` ou o IP da sua rede privada | `127.0.0.1` |
| `DATABASE_PATH` | Caminho do arquivo SQLite | `data/candidaturas.db` |

## Segurança

- Em produção (`NODE_ENV=production`) o aplicativo **recusa subir** sem
  `APP_PASSWORD` forte e diferente da senha pública de demonstração. Há teste
  automatizado cobrindo essa recusa.
- A sessão usa cookie `HttpOnly` assinado com HMAC.
- O Compose publica a porta apenas no `BIND_IP` configurado, que por padrão é
  `127.0.0.1`. Para acessar do celular, aponte `BIND_IP` para o IP da sua rede
  privada (por exemplo, Tailscale) e acesse só por ela.
- **Não exponha este aplicativo diretamente na internet pública** sem HTTPS e
  uma camada adicional de proteção. Ele foi feito para rede local/privada.
- Nenhum dado real vai no repositório: o seed de demonstração usa empresas
  fictícias e o `.env` real fica fora do Git.

## Estrutura

```
backend/
  src/        API Express, autenticação, repositório SQLite, regras de status
  tests/      testes automatizados da API (node:test)
frontend/
  src/app/    componente Angular, template e CSS responsivo
e2e/          suíte Playwright: testes de interface e de API
docs/         plano de testes e bug reports
Dockerfile    build multi-stage (Angular + backend) em imagem única
docker-compose.yml
.github/workflows/ci.yml    testes do backend, build e imagem Docker
.github/workflows/e2e.yml   suíte Playwright com relatório como artefato
```

## Roadmap

- [ ] Notificação de follow-up vencido
- [ ] Gráfico de candidaturas por semana
- [ ] Importação de CSV
- [ ] Múltiplos usuários
- [ ] PWA instalável no celular

## Licença

MIT. Veja [LICENSE](LICENSE).
