import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { UnpackedFile } from "./unpack.js";

const README_NAMES = [
  "readme.md",
  "readme.markdown",
  "readme.txt",
  "readme",
];

function findFile(files: UnpackedFile[], names: string[]): string | null {
  const lower = new Map(files.map((f) => [f.path.toLowerCase(), f.path]));
  for (const name of names) {
    const hit = lower.get(name);
    if (hit) return hit;
  }
  // also allow nested? prefer root only
  for (const f of files) {
    const base = f.path.split("/").pop()?.toLowerCase() ?? "";
    if (names.includes(base) && !f.path.includes("/")) return f.path;
  }
  return null;
}

function firstParagraph(md: string, maxChars: number): string {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const body: string[] = [];
  let started = false;
  for (const line of lines) {
    const t = line.trim();
    if (!started) {
      if (!t || t.startsWith("#") || t.startsWith("!") || t.startsWith("[")) {
        continue;
      }
      started = true;
    }
    if (!t) break;
    if (t.startsWith("#") || t.startsWith("```")) break;
    body.push(t.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/[*_`]/g, ""));
    if (body.join(" ").length >= maxChars) break;
  }
  return body.join(" ").replace(/\s+/g, " ").trim().slice(0, maxChars);
}

/**
 * Cheap non-LLM summary from package.json description + README lede.
 */
export function buildRepoSummary(
  treeDir: string,
  files: UnpackedFile[],
  repoId: string,
): string {
  const bits: string[] = [`Repo ${repoId}`];

  const pkgPath = findFile(files, ["package.json"]);
  if (pkgPath) {
    try {
      const pkg = JSON.parse(readFileSync(join(treeDir, pkgPath), "utf8")) as {
        name?: string;
        description?: string;
      };
      if (pkg.name) bits[0] = `Repo ${pkg.name}`;
      if (pkg.description?.trim()) {
        bits.push(pkg.description.trim().slice(0, 160));
      }
    } catch {
      /* ignore */
    }
  }

  const readmePath = findFile(files, README_NAMES);
  if (readmePath) {
    try {
      const md = readFileSync(join(treeDir, readmePath), "utf8");
      const para = firstParagraph(md, 180);
      if (para && !bits.some((b) => b.includes(para.slice(0, 40)))) {
        bits.push(para);
      }
    } catch {
      /* ignore */
    }
  }

  bits.push(`${files.length} indexed files.`);
  return bits.join(". ").replace(/\.\./g, ".").slice(0, 400);
}
