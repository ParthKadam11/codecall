import {
  ensureDataDirs,
  getLatestMeta,
  loadLatestFromDiskIfNeeded,
  rememberMeta,
  repoPaths,
  touchRepoAccess,
  writeMeta,
  type RepoMeta,
} from "./cache.js";
import { enforceRepoCacheBudget } from "./evict.js";
import { buildFtsIndex, ftsIndexExists } from "./fts.js";
import { downloadTarball, resolveDefaultSha, RepoIngestError } from "./github.js";
import { buildRepoSummary } from "./summary.js";
import { buildSymbolMap, symbolMapExists } from "./symbols.js";
import { unpackTarballToDir } from "./unpack.js";

function ensureSideIndexes(
  treeDir: string,
  files: RepoMeta["files"],
  ftsPath: string,
  symbolsPath: string,
): void {
  if (!ftsIndexExists(ftsPath)) {
    buildFtsIndex(treeDir, files, ftsPath);
  }
  if (!symbolMapExists(symbolsPath)) {
    buildSymbolMap(treeDir, files, symbolsPath);
  }
}

export type IndexResult =
  | { ok: true; meta: RepoMeta; cacheHit: boolean }
  | { ok: false; code: string; message: string };

export async function indexPublicRepo(input: {
  owner: string;
  repo: string;
  canonicalUrl: string;
}): Promise<IndexResult> {
  const owner = input.owner;
  const repo = input.repo;
  const repoId = `${owner}/${repo}`.toLowerCase();

  try {
    await ensureDataDirs();
    const { sha, defaultBranch } = await resolveDefaultSha(owner, repo);
    const paths = repoPaths(owner, repo, sha);

    const existing =
      (await loadLatestFromDiskIfNeeded(owner, repo, sha)) ??
      null;
    if (existing?.status === "ready" && existing.sha === sha) {
      ensureSideIndexes(
        paths.treeDir,
        existing.files,
        paths.ftsPath,
        paths.symbolsPath,
      );
      const touched = await touchRepoAccess(existing);
      return { ok: true, meta: touched, cacheHit: true };
    }

    // Also check in-memory for same sha
    const mem = getLatestMeta(repoId);
    if (mem?.sha === sha && mem.status === "ready") {
      ensureSideIndexes(
        paths.treeDir,
        mem.files,
        paths.ftsPath,
        paths.symbolsPath,
      );
      const touched = await touchRepoAccess(mem);
      return { ok: true, meta: touched, cacheHit: true };
    }

    const tarball = await downloadTarball(owner, repo, sha);
    const { files, skipped } = await unpackTarballToDir(
      tarball,
      paths.treeDir,
    );

    buildFtsIndex(paths.treeDir, files, paths.ftsPath);
    buildSymbolMap(paths.treeDir, files, paths.symbolsPath);
    const summary = buildRepoSummary(paths.treeDir, files, repoId);

    const now = new Date().toISOString();
    const meta: RepoMeta = {
      repoId,
      owner,
      repo,
      sha,
      defaultBranch,
      canonicalUrl: input.canonicalUrl,
      indexedAt: now,
      lastAccessAt: now,
      fileCount: files.length,
      skipped,
      files,
      status: "ready",
      message: `Indexed ${files.length} files at ${sha.slice(0, 7)}`,
      summary,
    };

    await writeMeta(paths.metaPath, meta);
    rememberMeta(meta);
    await enforceRepoCacheBudget();
    return { ok: true, meta, cacheHit: false };
  } catch (err) {
    if (err instanceof RepoIngestError) {
      return { ok: false, code: err.code, message: err.message };
    }
    const message = err instanceof Error ? err.message : "Index failed";
    return { ok: false, code: "index_error", message };
  }
}
