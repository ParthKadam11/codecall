import type { Cite } from "@codecall/shared";
import {
  listFiles,
  readRepoFile,
  searchRepo,
} from "../repo/tools.js";
import type { LlmToolCall } from "../providers/types.js";

export type ToolExecution = {
  name: string;
  ok: boolean;
  summary: string;
  payload: unknown;
  cite?: Cite;
};

function asString(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function asInt(v: unknown, fallback?: number): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return Math.trunc(v);
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) {
    return Math.trunc(Number(v));
  }
  return fallback;
}

export async function executeCodeTool(
  repoId: string,
  call: LlmToolCall,
): Promise<ToolExecution> {
  const name = call.name;
  const args = call.arguments ?? {};

  try {
    switch (name) {
      case "list_files": {
        const result = listFiles(repoId, asString(args.path));
        if (!result.ok) {
          return { name, ok: false, summary: result.message, payload: { error: result.message } };
        }
        return {
          name,
          ok: true,
          summary: `${result.data.total} paths`,
          payload: result.data,
        };
      }
      case "search": {
        const result = await searchRepo(repoId, asString(args.query));
        if (!result.ok) {
          return { name, ok: false, summary: result.message, payload: { error: result.message } };
        }
        const first = result.data.hits[0];
        return {
          name,
          ok: true,
          summary: `${result.data.hits.length} hits`,
          payload: result.data,
          cite: first
            ? {
                path: first.path,
                startLine: first.line,
                endLine: first.line,
              }
            : undefined,
        };
      }
      case "read_file": {
        const result = await readRepoFile(
          repoId,
          asString(args.path),
          asInt(args.startLine, 1) ?? 1,
          asInt(args.endLine),
        );
        if (!result.ok) {
          return { name, ok: false, summary: result.message, payload: { error: result.message } };
        }
        return {
          name,
          ok: true,
          summary: `${result.data.path}:${result.data.startLine}-${result.data.endLine}`,
          payload: result.data,
          cite: {
            path: result.data.path,
            startLine: result.data.startLine,
            endLine: result.data.endLine,
          },
        };
      }
      case "find_definition": {
        const symbol = asString(args.symbol);
        const patterns = [
          `function ${symbol}`,
          `class ${symbol}`,
          `const ${symbol}`,
          `let ${symbol}`,
          `type ${symbol}`,
          `interface ${symbol}`,
          `def ${symbol}`,
          `${symbol} =`,
        ];
        const hits: Array<{ path: string; line: number; text: string }> = [];
        for (const p of patterns) {
          const result = await searchRepo(repoId, p);
          if (result.ok) hits.push(...result.data.hits);
          if (hits.length >= 8) break;
        }
        const first = hits[0];
        return {
          name,
          ok: true,
          summary: `${hits.length} candidates for ${symbol}`,
          payload: { symbol, hits: hits.slice(0, 8) },
          cite: first
            ? {
                path: first.path,
                startLine: first.line,
                endLine: first.line,
              }
            : undefined,
        };
      }
      default:
        return {
          name,
          ok: false,
          summary: `Unknown tool ${name}`,
          payload: { error: `Unknown tool ${name}` },
        };
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "tool failed";
    return { name, ok: false, summary: message, payload: { error: message } };
  }
}
