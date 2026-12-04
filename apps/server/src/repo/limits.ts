export const REPO_LIMITS = {
  maxTarballBytes: 30 * 1024 * 1024, // 30 MB compressed
  maxExtractedBytes: 80 * 1024 * 1024, // 80 MB on disk
  maxFilesIndexed: 500,
  /** Hard cap on tar members considered (incl. dirs/skipped) before abort. */
  maxTarEntries: 8_000,
  maxPathLength: 240,
  maxFileBytes: 400_000, // skip huge individual files
  maxSearchHits: 20,
  maxReadLines: 200,
} as const;

/** Path segments / names we never index */
export const SKIP_DIR_NAMES = new Set([
  ".git",
  "node_modules",
  "vendor",
  "dist",
  "build",
  ".next",
  "coverage",
  "__pycache__",
  ".venv",
  "venv",
  "target",
  ".turbo",
]);

const BINARY_EXT = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".pdf",
  ".zip",
  ".gz",
  ".tar",
  ".tgz",
  ".7z",
  ".rar",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".bin",
  ".wasm",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".mp3",
  ".mp4",
  ".webm",
  ".mov",
  ".lock",
  ".map",
  ".parquet",
  ".sqlite",
  ".db",
  ".pyc",
  ".class",
  ".o",
  ".a",
  ".jar",
  ".apk",
  ".dmg",
  ".iso",
]);

export function shouldSkipFile(relativePath: string): boolean {
  const parts = relativePath.split(/[/\\]/).filter(Boolean);
  if (parts.some((p) => SKIP_DIR_NAMES.has(p))) return true;
  const base = parts.at(-1) ?? "";
  if (base.startsWith(".")) {
    // allow common config files
    if (
      !(
        base === ".gitignore" ||
        base === ".env.example" ||
        base.endsWith(".yml") ||
        base.endsWith(".yaml") ||
        base.endsWith(".json") ||
        base.endsWith(".toml")
      )
    ) {
      // still allow .eslintrc etc that look like config
      if (!/^\.[a-z0-9].+/i.test(base)) return true;
    }
  }
  const dot = base.lastIndexOf(".");
  if (dot >= 0) {
    const ext = base.slice(dot).toLowerCase();
    if (BINARY_EXT.has(ext)) return true;
  }
  return false;
}
