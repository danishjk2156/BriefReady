import { createApp } from './app.js';
import { env } from './config/env.js';
import { closePool, getPool } from './db/pool.js';
import { defaultBriefRepository, type BriefRepository } from './services/brief.repository.js';
import { FileBriefRepository } from './services/fileBrief.repository.js';

async function resolveRepository(): Promise<BriefRepository> {
  if (env.NODE_ENV === 'production') {
    return defaultBriefRepository;
  }
  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    console.log('Connected to PostgreSQL repository.');
    return defaultBriefRepository;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(
      `PostgreSQL unavailable (${msg}). Using local JSON file repository fallback for dev.`
    );
    return new FileBriefRepository();
  }
}

const repo = await resolveRepository();
const app = createApp({ repo });

const server = app.listen(env.PORT, () => {
  console.log(`BriefReady backend listening on http://localhost:${env.PORT}`);
});

const shutdown = async (signal: string) => {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
