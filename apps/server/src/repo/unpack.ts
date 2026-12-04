import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, normalize } from "node:path";
import * as tar from "tar";
import { RepoIngestError } from "./github.js";
import { REPO_LIMITS, SKIP_DIR_NAMES, shouldSkipFile } from "./limits.js";

export type UnpackedFile = {
  path: string;
  bytes: number;
};

async function walkAndPrune(root: string): Promise<{
  files: UnpackedFile[];
  skipped: number;
}> {
  const files: UnpackedFile[] = [];
  let skipped = 0;
  let extractedBytes = 0;

  async function walk(dir: string, prefix: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const abs = join(dir, entry.name);

      if (entry.isSymbolicLink()) {
        await rm(abs, { force: true });
        skipped += 1;
        continue;
      }

      if (entry.isDirectory()) {
        if (SKIP_DIR_NAMES.has(entry.name)) {
          await rm(abs, { recursive: true, force: true });
          skipped += 1;
          continue;
        }
        await walk(abs, rel);
        // remove empty dirs later implicitly by not caring
        continue;
      }

      if (!entry.isFile()) {
        await rm(abs, { recursive: true, force: true });
        skipped += 1;
        continue;
      }

      if (shouldSkipFile(rel)) {
        await rm(abs, { force: true });
        skipped += 1;
        continue;
      }

      const s = await stat(abs);
      if (s.size > REPO_LIMITS.maxFileBytes) {
        await rm(abs, { force: true });
        skipped += 1;
        continue;
      }

      if (files.length >= REPO_LIMITS.maxFilesIndexed) {
        await rm(abs, { force: true });
        skipped += 1;
        continue;
      }

      if (extractedBytes + s.size > REPO_LIMITS.maxExtractedBytes) {
        await rm(abs, { force: true });
        throw new RepoIngestError(
          "Extracted repository exceeds size limit.",
          "too_large",
        );
      }

      extractedBytes += s.size;
      files.push({ path: rel.replace(/\\/g, "/"), bytes: s.size });
    }
  }

  await walk(root, "");
  return { files, skipped };
}

/**
 * Hostile-safe unpack: rejects escaping paths and link types during extract,
 * then prunes binaries / junk / over-cap files.
 */
export async function unpackTarballToDir(
  tarball: Buffer,
  destRoot: string,
): Promise<{ files: UnpackedFile[]; skipped: number }> {
  await rm(destRoot, { recursive: true, force: true });
  await mkdir(destRoot, { recursive: true });

  const tmp = await mkdtemp(join(tmpdir(), "codecall-tar-"));
  const archivePath = join(tmp, "repo.tar.gz");
  try {
    await writeFile(archivePath, tarball);

    let tarEntries = 0;
    await tar.x({
      file: archivePath,
      cwd: destRoot,
      strip: 1,
      preservePaths: false,
      // Never restore ownership / modes that could make files executable oddly.
      // (node-tar still writes files; we prune aggressively afterward.)
      filter(path, entry) {
        tarEntries += 1;
        if (tarEntries > REPO_LIMITS.maxTarEntries) {
          throw new RepoIngestError(
            "Archive has too many entries to unpack safely.",
            "too_large",
          );
        }
        // Only plain files and directories
        if (
          entry.type === "SymbolicLink" ||
          entry.type === "Link" ||
          entry.type === "BlockDevice" ||
          entry.type === "CharacterDevice" ||
          entry.type === "FIFO"
        ) {
          return false;
        }
        const normalized = normalize(path).replace(/\\/g, "/");
        if (normalized.length > REPO_LIMITS.maxPathLength) {
          return false;
        }
        if (
          normalized.startsWith("/") ||
          normalized.split("/").includes("..") ||
          normalized.includes("\0")
        ) {
          return false;
        }
        return true;
      },
    });

    return walkAndPrune(destRoot);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

export async function ensureParent(filePath: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
}
