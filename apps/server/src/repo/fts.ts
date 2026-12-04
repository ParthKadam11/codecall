import { accessSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { REPO_LIMITS } from "./limits.js";
import type { UnpackedFile } from "./unpack.js";

type FtsHit = { path: string; line: number; text: string };

/** Turn a user query into a safe FTS5 MATCH expression. */
export function toFtsQuery(raw: string): string | null {
  const cleaned = raw.trim().replace(/["']/g, " ");
  if (!cleaned) return null;

  // Identifier / path-ish: phrase + prefix (covers partial symbols)
  if (/^[a-zA-Z0-9_./$@:-]+$/.test(cleaned)) {
    return `"${cleaned}"*`;
  }

  const parts = cleaned
    .split(/\s+/)
    .map((p) => p.replace(/[^\w./$@:-]/g, ""))
    .filter((p) => p.length > 0)
    .slice(0, 6);
  if (!parts.length) return null;
  return parts.map((p) => `"${p}"*`).join(" AND ");
}

export function buildFtsIndex(
  treeDir: string,
  files: UnpackedFile[],
  dbPath: string,
): void {
  try {
    rmSync(dbPath, { force: true });
  } catch {
    /* ignore */
  }
  try {
    rmSync(`${dbPath}-wal`, { force: true });
    rmSync(`${dbPath}-shm`, { force: true });
  } catch {
    /* ignore */
  }

  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE VIRTUAL TABLE lines USING fts5(
        path UNINDEXED,
        line UNINDEXED,
        text,
        tokenize = 'unicode61'
      );
    `);

    const insert = db.prepare(
      "INSERT INTO lines(path, line, text) VALUES (?, ?, ?)",
    );
    db.exec("BEGIN");
    try {
      for (const file of files) {
        let body: string;
        try {
          body = readFileSync(join(treeDir, file.path), "utf8");
        } catch {
          continue;
        }
        const rows = body.split(/\r?\n/);
        for (let i = 0; i < rows.length; i++) {
          const text = rows[i] ?? "";
          if (!text.trim()) continue;
          insert.run(file.path, i + 1, text.slice(0, 2000));
        }
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  } finally {
    db.close();
  }
}

export function ftsIndexExists(dbPath: string): boolean {
  try {
    accessSync(dbPath);
    return true;
  } catch {
    return false;
  }
}

export function searchFts(
  dbPath: string,
  query: string,
  limit: number = REPO_LIMITS.maxSearchHits,
): FtsHit[] {
  const match = toFtsQuery(query);
  if (!match) return [];

  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const stmt = db.prepare(`
      SELECT path, line, text
      FROM lines
      WHERE lines MATCH ?
      LIMIT ?
    `);
    const rows = stmt.all(match, limit) as Array<{
      path: string;
      line: number;
      text: string;
    }>;
    return rows.map((r) => ({
      path: r.path,
      line: Number(r.line),
      text: String(r.text).slice(0, 240),
    }));
  } catch {
    return [];
  } finally {
    db.close();
  }
}
