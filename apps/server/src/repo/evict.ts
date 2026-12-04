import { readdir, rm, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "../config.js";
import { readMeta, type RepoMeta } from "./cache.js";

async function dirBytes(root: string): Promise<number> {
  let total = 0;
  async function walk(dir: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const abs = join(dir, e.name);
      if (e.isDirectory()) {
        await walk(abs);
      } else if (e.isFile()) {
        try {
          total += (await stat(abs)).size;
        } catch {
          /* ignore */
        }
      }
    }
  }
  await walk(root);
  return total;
}

type CacheEntry = {
  root: string;
  bytes: number;
  accessMs: number;
  meta: RepoMeta | null;
};

function accessTime(meta: RepoMeta | null, fallbackMs: number): number {
  if (!meta) return fallbackMs;
  const raw = meta.lastAccessAt ?? meta.indexedAt;
  const t = Date.parse(raw);
  return Number.isFinite(t) ? t : fallbackMs;
}

export function isMetaWithinTtl(meta: RepoMeta, now = Date.now()): boolean {
  const indexed = Date.parse(meta.indexedAt);
  if (!Number.isFinite(indexed)) return false;
  const ttlMs = env.repoCacheTtlDays * 24 * 60 * 60 * 1000;
  return now - indexed <= ttlMs;
}

/**
 * Drop TTL-expired repo caches, then LRU-evict until under REPO_CACHE_MAX_GB.
 * Safe to call after each successful index.
 */
export async function enforceRepoCacheBudget(
  dataDir = env.dataDir,
): Promise<{ removed: string[]; bytesFreed: number }> {
  const reposRoot = resolve(process.cwd(), dataDir, "repos");
  let names: string[];
  try {
    names = await readdir(reposRoot);
  } catch {
    return { removed: [], bytesFreed: 0 };
  }

  const entries: CacheEntry[] = [];
  for (const name of names) {
    const root = join(reposRoot, name);
    let st;
    try {
      st = await stat(root);
    } catch {
      continue;
    }
    if (!st.isDirectory()) continue;
    const meta = await readMeta(join(root, "meta.json"));
    const bytes = await dirBytes(root);
    entries.push({
      root,
      bytes,
      accessMs: accessTime(meta, st.mtimeMs),
      meta,
    });
  }

  const removed: string[] = [];
  let bytesFreed = 0;
  const now = Date.now();
  const alive: CacheEntry[] = [];

  for (const e of entries) {
    const expired = !e.meta || !isMetaWithinTtl(e.meta, now);
    if (!expired) {
      alive.push(e);
      continue;
    }
    try {
      await rm(e.root, { recursive: true, force: true });
      removed.push(e.root);
      bytesFreed += e.bytes;
    } catch {
      /* ignore */
    }
  }

  let total = alive.reduce((s, e) => s + e.bytes, 0);
  const maxBytes = env.repoCacheMaxGb * 1024 * 1024 * 1024;
  alive.sort((a, b) => a.accessMs - b.accessMs);

  for (const e of alive) {
    if (total <= maxBytes) break;
    try {
      await rm(e.root, { recursive: true, force: true });
      removed.push(e.root);
      bytesFreed += e.bytes;
      total -= e.bytes;
    } catch {
      /* ignore */
    }
  }

  return { removed, bytesFreed };
}
