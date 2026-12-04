import { access, mkdir, readFile, rm, writeFile } from "node:fs/promises";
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

export async function writeMeta(metaPath: string, meta: RepoMeta): Promise<void> {
  await mkdir(join(metaPath, ".."), { recursive: true });
  await writeFile(metaPath, JSON.stringify(meta, null, 2), "utf8");
}

/** In-memory index of latest ready repo by repoId (owner/repo). */
const latestByRepoId = new Map<string, RepoMeta>();

export function rememberMeta(meta: RepoMeta): void {
  latestByRepoId.set(meta.repoId, meta);
}

export function forgetMeta(repoId: string): void {
  latestByRepoId.delete(repoId.toLowerCase());
}

export function getLatestMeta(repoId: string): RepoMeta | null {
  return latestByRepoId.get(repoId.toLowerCase()) ?? null;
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
