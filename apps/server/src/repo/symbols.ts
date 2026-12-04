import { accessSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { UnpackedFile } from "./unpack.js";

export type SymbolKind =
  | "function"
  | "class"
  | "const"
  | "type"
  | "interface"
  | "method"
  | "other";

export type SymbolEntry = {
  name: string;
  kind: SymbolKind;
  path: string;
  line: number;
  text: string;
};

const SOURCE_EXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".kt",
  ".cs",
  ".rb",
  ".php",
]);

const PATTERNS: Array<{ kind: SymbolKind; re: RegExp }> = [
  {
    kind: "function",
    re: /^\s*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/,
  },
  {
    kind: "class",
    re: /^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
  },
  {
    kind: "interface",
    re: /^\s*(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/,
  },
  {
    kind: "type",
    re: /^\s*(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*=/,
  },
  {
    kind: "const",
    re: /^\s*(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/,
  },
  {
    kind: "function",
    re: /^\s*def\s+([A-Za-z_][\w]*)\s*\(/,
  },
  {
    kind: "class",
    re: /^\s*class\s+([A-Za-z_][\w]*)\s*[:(\{]/,
  },
  {
    kind: "function",
    re: /^\s*func\s+(?:\([^)]*\)\s*)?([A-Za-z_][\w]*)\s*\(/,
  },
  {
    kind: "function",
    re: /^\s*(?:pub(?:lic)?\s+)?(?:async\s+)?fn\s+([A-Za-z_][\w]*)\s*[<\(]/,
  },
  {
    kind: "method",
    re: /^\s+(?:async\s+)?([A-Za-z_$][\w$]*)\s*\([^;]*\)\s*\{?\s*$/,
  },
];

const MAX_SYMBOLS = 8_000;

function isSourcePath(path: string): boolean {
  const base = path.split("/").pop() ?? "";
  const dot = base.lastIndexOf(".");
  if (dot < 0) return false;
  return SOURCE_EXT.has(base.slice(dot).toLowerCase());
}

export function extractSymbols(
  treeDir: string,
  files: UnpackedFile[],
): SymbolEntry[] {
  const out: SymbolEntry[] = [];
  const seen = new Set<string>();

  for (const file of files) {
    if (out.length >= MAX_SYMBOLS) break;
    if (!isSourcePath(file.path)) continue;

    let body: string;
    try {
      body = readFileSync(join(treeDir, file.path), "utf8");
    } catch {
      continue;
    }

    const lines = body.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (out.length >= MAX_SYMBOLS) break;
      const text = lines[i] ?? "";
      if (!text.trim() || text.trimStart().startsWith("//")) continue;

      for (const { kind, re } of PATTERNS) {
        const m = re.exec(text);
        if (!m?.[1]) continue;
        const name = m[1];
        // Skip noisy one-letter / constructor noise from method heuristic
        if (kind === "method" && (name === "if" || name === "for" || name === "while" || name === "switch" || name === "catch" || name === "return")) {
          break;
        }
        const key = `${name}|${file.path}|${i + 1}`;
        if (seen.has(key)) break;
        seen.add(key);
        out.push({
          name,
          kind,
          path: file.path,
          line: i + 1,
          text: text.trim().slice(0, 200),
        });
        break;
      }
    }
  }

  return out;
}

export function writeSymbolMap(path: string, symbols: SymbolEntry[]): void {
  writeFileSync(
    path,
    JSON.stringify({ version: 1, count: symbols.length, symbols }, null, 0),
    "utf8",
  );
}

export function symbolMapExists(path: string): boolean {
  try {
    accessSync(path);
    return true;
  } catch {
    return false;
  }
}

export function loadSymbolMap(path: string): SymbolEntry[] {
  try {
    const raw = JSON.parse(readFileSync(path, "utf8")) as {
      symbols?: SymbolEntry[];
    };
    return Array.isArray(raw.symbols) ? raw.symbols : [];
  } catch {
    return [];
  }
}

export function findSymbolsByName(
  symbols: SymbolEntry[],
  name: string,
  limit = 8,
): SymbolEntry[] {
  const q = name.trim();
  if (!q) return [];
  const exact = symbols.filter((s) => s.name === q);
  if (exact.length) return exact.slice(0, limit);
  const lower = q.toLowerCase();
  return symbols
    .filter((s) => s.name.toLowerCase() === lower || s.name.toLowerCase().includes(lower))
    .slice(0, limit);
}

export function buildSymbolMap(
  treeDir: string,
  files: UnpackedFile[],
  outPath: string,
): SymbolEntry[] {
  const symbols = extractSymbols(treeDir, files);
  writeSymbolMap(outPath, symbols);
  return symbols;
}
