import {
  access,
  mkdir,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { env } from "../config.js";
import { isMetaWithinTtl } from "./evict.js";
import type { UnpackedFile } from "./unpack.js";

export type RepoMeta = {
  repoId: string;
  owner: string;
  repo: string;
  sha: string;
  defaultBranch: string;
  canonicalUrl: string;
  indexedAt: string;
  /** Updated on cache hit / tool use for LRU eviction. */
  lastAccessAt?: string;
  fileCount: number;
  skipped: number;
  files: UnpackedFile[];
  status: "ready" | "error";
  message?: string;
  /** Short non-LLM blurb from package.json / README. */
  summary?: string;
};

function dataRoot(): string {
  return resolve(process.cwd(), env.dataDir);
}

export function cacheKey(owner: string, repo: string, sha: string): string {
  return `${owner.toLowerCase()}__${repo.toLowerCase()}__${sha.slice(0, 12)}`;
}

export function repoPaths(owner: string, repo: string, sha: string) {
  const key = cacheKey(owner, repo, sha);
  const root = join(dataRoot(), "repos", key);
  return {
    key,
    root,
    treeDir: join(root, "tree"),
    metaPath: join(root, "meta.json"),
    ftsPath: join(root, "fts.sqlite"),
    symbolsPath: join(root, "symbols.json"),
  };
}

export async function ensureDataDirs(): Promise<void> {
  await mkdir(join(dataRoot(), "repos"), { recursive: true });
}

export async function readMeta(metaPath: string): Promise<RepoMeta | null> {
  try {
    await access(metaPath);
    const raw = await readFile(metaPath, "utf8");
    return JSON.parse(raw) as RepoMeta;
  } catch {
    return null;
  }
}

function readMetaSync(metaPath: string): RepoMeta | null {
  try {
    const raw = readFileSync(metaPath, "utf8");
    return JSON.parse(raw) as RepoMeta;
  } catch {
    return null;
  }
}

export async function writeMeta(metaPath: string, meta: RepoMeta): Promise<void> {
  await mkdir(join(metaPath, ".."), { recursive: true });
  await writeFile(metaPath, JSON.stringify(meta, null, 2), "utf8");
}

/** In-memory index of latest ready repo by repoId (owner/repo, always lowercase). */
const latestByRepoId = new Map<string, RepoMeta>();

export function rememberMeta(meta: RepoMeta): void {
  const repoId = meta.repoId.toLowerCase();
  latestByRepoId.set(repoId, { ...meta, repoId });
}

export function forgetMeta(repoId: string): void {
  latestByRepoId.delete(repoId.toLowerCase());
}

/**
 * Sync hydrate from disk when memory is cold (server restart / tsx watch).
 * Picks the newest ready TTL-valid cache for owner/repo.
 */
function hydrateFromDiskSync(repoId: string): RepoMeta | null {
  const key = repoId.toLowerCase();
  const parts = key.split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const prefix = `${parts[0]}__${parts[1]}__`.toLowerCase();
  const reposDir = join(dataRoot(), "repos");

  let names: string[];
  try {
    names = readdirSync(reposDir);
  } catch {
    return null;
  }

  let best: RepoMeta | null = null;
  let bestAccess = -1;
  for (const name of names) {
    if (!name.toLowerCase().startsWith(prefix)) continue;
    const meta = readMetaSync(join(reposDir, name, "meta.json"));
    if (!meta || meta.status !== "ready") continue;
    if (!isMetaWithinTtl(meta)) continue;
    const accessMs = Date.parse(meta.lastAccessAt ?? meta.indexedAt) || 0;
    if (accessMs >= bestAccess) {
      best = meta;
      bestAccess = accessMs;
    }
  }
  if (best) rememberMeta(best);
  return best ? latestByRepoId.get(key) ?? best : null;
}

export function getLatestMeta(repoId: string): RepoMeta | null {
  const key = repoId.toLowerCase();
  return latestByRepoId.get(key) ?? hydrateFromDiskSync(key);
}

/** Warm memory from every ready on-disk repo (boot). */
export async function hydrateRepoCacheFromDisk(): Promise<number> {
  await ensureDataDirs();
  const reposDir = join(dataRoot(), "repos");
  let names: string[];
  try {
    names = await readdir(reposDir);
  } catch {
    return 0;
  }
  let n = 0;
  for (const name of names) {
    const meta = await readMeta(join(reposDir, name, "meta.json"));
    if (!meta || meta.status !== "ready") continue;
    if (!isMetaWithinTtl(meta)) continue;
    const existing = latestByRepoId.get(meta.repoId.toLowerCase());
    const accessMs = Date.parse(meta.lastAccessAt ?? meta.indexedAt) || 0;
    const existingMs = existing
      ? Date.parse(existing.lastAccessAt ?? existing.indexedAt) || 0
      : -1;
    if (!existing || accessMs >= existingMs) {
      rememberMeta(meta);
      n += 1;
    }
  }
  return n;
}

export async function touchRepoAccess(meta: RepoMeta): Promise<RepoMeta> {
  const next: RepoMeta = {
    ...meta,
    lastAccessAt: new Date().toISOString(),
  };
  const { metaPath } = repoPaths(meta.owner, meta.repo, meta.sha);
  await writeMeta(metaPath, next);
  rememberMeta(next);
  return next;
}

export async function loadLatestFromDiskIfNeeded(
  owner: string,
  repo: string,
  sha: string,
): Promise<RepoMeta | null> {
  const { metaPath, root } = repoPaths(owner, repo, sha);
  const meta = await readMeta(metaPath);
  if (!meta || meta.status !== "ready") return meta;

  if (!isMetaWithinTtl(meta)) {
    await rm(root, { recursive: true, force: true }).catch(() => undefined);
    forgetMeta(meta.repoId);
    return null;
  }

  rememberMeta(meta);
  return meta;
}
