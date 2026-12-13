import { createApp } from './app.js';
import { env } from './config/env.js';
import { closePool, getPool } from './db/pool.js';
import {
  defaultUserRepository,
  FileUserRepository,
  type UserRepository
} from './services/auth.service.js';
import {
  defaultProjectRepository,
  FileProjectRepository,
  type ProjectRepository
} from './services/project.repository.js';

async function resolveRepositories(): Promise<{
  projectRepo: ProjectRepository;
  userRepo: UserRepository;
}> {
  if (env.NODE_ENV === 'production') {
    return { projectRepo: defaultProjectRepository, userRepo: defaultUserRepository };
  }
  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    console.log('Connected to PostgreSQL repository.');
    return { projectRepo: defaultProjectRepository, userRepo: defaultUserRepository };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(
      `PostgreSQL unavailable (${msg}). Using local JSON file repository fallback for dev.`
    );
    return { projectRepo: new FileProjectRepository(), userRepo: new FileUserRepository() };
  }
}

const { projectRepo, userRepo } = await resolveRepositories();
const app = createApp({ projectRepo, userRepo });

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
