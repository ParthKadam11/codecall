import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { env } from "../config.js";
import type { UnpackedFile } from "./unpack.js";

export type RepoMeta = {
  repoId: string;
  owner: string;
  repo: string;
  sha: string;
  defaultBranch: string;
  canonicalUrl: string;
  indexedAt: string;
  fileCount: number;
  skipped: number;
  files: UnpackedFile[];
  status: "ready" | "error";
  message?: string;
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

export function getLatestMeta(repoId: string): RepoMeta | null {
  return latestByRepoId.get(repoId.toLowerCase()) ?? null;
}

export async function loadLatestFromDiskIfNeeded(
  owner: string,
  repo: string,
  sha: string,
): Promise<RepoMeta | null> {
  const { metaPath } = repoPaths(owner, repo, sha);
  const meta = await readMeta(metaPath);
  if (meta?.status === "ready") rememberMeta(meta);
  return meta;
}
