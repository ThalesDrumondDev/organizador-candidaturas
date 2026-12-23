#!/usr/bin/env bash
# Sobe o Organizador de Candidaturas para a suíte E2E:
# builda frontend e backend, usa banco SQLite temporário isolado e
# senha de teste fictícia. Nunca aponta para o servidor real.
set -euo pipefail
cd "$(dirname "$0")/../.."

export HOST=127.0.0.1
export PORT="${E2E_PORT:-8091}"
export APP_PASSWORD="${E2E_PASSWORD:-senha-de-teste-e2e-123}"
export SEED_DEMO=false
export DATABASE_PATH="${E2E_DATABASE_PATH:-$(mktemp -u /tmp/organizador-e2e-XXXXXX.db)}"

if [ "${E2E_SKIP_BUILD:-}" != "1" ]; then
  (cd backend && { [ -d node_modules ] || npm ci --include=dev --no-audit --no-fund; } && npm run build)
  (cd frontend && { [ -d node_modules ] || npm ci --include=dev --no-audit --no-fund; } && npm run build)
  rm -rf backend/public
  cp -r frontend/dist/organizador-candidaturas/browser backend/public
fi

echo "E2E: app em http://127.0.0.1:${PORT} (banco temporário: ${DATABASE_PATH})"
NODE_ENV=production exec node backend/dist/src/server.js
