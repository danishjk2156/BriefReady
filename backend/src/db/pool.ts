import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { env } from '../config/env.js';

export interface DbQueryClient {
  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    values?: unknown[]
  ): Promise<QueryResult<T>>;
}

let poolInstance: Pool | null = null;

export function getPool(): Pool {
  if (!poolInstance) {
    if (env.DATABASE_URL) {
      const isSupabase = env.DATABASE_URL.includes('supabase');
      poolInstance = new Pool({
        connectionString: env.DATABASE_URL,
        max: process.env.VERCEL ? 3 : 10,
        ...(isSupabase ? { ssl: { rejectUnauthorized: false } } : {})
      });
    } else {
      poolInstance = new Pool();
    }
  }
  return poolInstance;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
