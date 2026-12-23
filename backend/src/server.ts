import * as path from 'node:path';
import { createApp } from './app';
import { ApplicationRepository } from './db';

const port = Number(process.env.PORT || 8090);
const host = process.env.HOST || '0.0.0.0';
const databasePath =
  process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'candidaturas.db');

const repository = new ApplicationRepository(databasePath);
if (process.env.SEED_DEMO === 'true') {
  repository.seedDemoIfEmpty();
}

const app = createApp({ repository });
app.listen(port, host, () => {
  console.log(`Organizador de candidaturas ouvindo em http://${host}:${port}`);
});
