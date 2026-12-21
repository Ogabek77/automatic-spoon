// Local/test database engine: real Postgres compiled to WASM (no server needed).
import { PGlite } from '@electric-sql/pglite';
import type { Db, Row, Stmt } from '../api/_lib/db.js';

export const createPgliteDb = async (dataDir?: string): Promise<Db & { close: () => Promise<void> }> => {
  const pg = new PGlite(dataDir);
  await pg.waitReady;
  return {
    async q<T = Row>(text: string, params: unknown[] = []) {
      const r = await pg.query<T>(text, params as any[]);
      return r.rows;
    },
    async batch(stmts: Stmt[]) {
      return pg.transaction(async (tx) => {
        const out: Row[][] = [];
        for (const s of stmts) out.push((await tx.query<Row>(s.text, (s.params || []) as any[])).rows);
        return out;
      });
    },
    close: () => pg.close(),
  };
};
