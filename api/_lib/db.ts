import { neon } from '@neondatabase/serverless';

export type Row = Record<string, any>;
export interface Stmt {
  text: string;
  params?: unknown[];
}

export interface Db {
  q<T = Row>(text: string, params?: unknown[]): Promise<T[]>;
  /** Run statements atomically (one transaction, non-interactive). */
  batch(stmts: Stmt[]): Promise<Row[][]>;
}

let current: Db | null = null;

/** Lets local scripts/tests plug in another engine (PGlite). */
export const setDb = (db: Db | null) => {
  current = db;
};

const connectionString = () =>
  process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL_UNPOOLED || '';

export const hasDb = () => Boolean(current || connectionString());

export const db = (): Db => {
  if (current) return current;
  const url = connectionString();
  if (!url) throw new Error('DATABASE_URL is not configured');
  const sql = neon(url);
  current = {
    async q<T = Row>(text: string, params: unknown[] = []) {
      return (await sql.query(text, params as any[])) as T[];
    },
    async batch(stmts: Stmt[]) {
      return (await sql.transaction(stmts.map((s) => sql.query(s.text, (s.params || []) as any[])))) as Row[][];
    },
  };
  return current;
};

/** JSON parameter helper: always pass jsonb values as strings and cast with ::jsonb. */
export const J = (v: unknown) => JSON.stringify(v ?? null);
