import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const SKILL_ROOT = resolve(__dirname, "..");
export const REPO_ROOT = resolve(SKILL_ROOT, "../../..");

export function runId() {
  return (
    process.env.CODECALL_VERIFY_RUN_ID ??
    `run-${new Date().toISOString().replace(/[:.]/g, "-")}`
  );
}

export function defaultPort() {
  return Number(process.env.CODECALL_VERIFY_PORT || 18787);
}

export function pathsFor(id = runId()) {
  const artifacts = join(SKILL_ROOT, "artifacts", id);
  const dataDir = join(SKILL_ROOT, ".scratch", id, "data");
  const pidFile = join(SKILL_ROOT, ".scratch", id, "server.pid");
  const logFile = join(SKILL_ROOT, ".scratch", id, "server.log");
  const metaFile = join(SKILL_ROOT, ".scratch", id, "meta.json");
  return {
    artifacts,
    dataDir,
    pidFile,
    logFile,
    metaFile,
    scratch: join(SKILL_ROOT, ".scratch", id),
  };
}

export async function ensureDirs(id = runId()) {
  const p = pathsFor(id);
  await mkdir(p.artifacts, { recursive: true });
  await mkdir(p.dataDir, { recursive: true });
  await mkdir(p.scratch, { recursive: true });
  return p;
}

export function baseUrl(port = defaultPort()) {
  return `http://127.0.0.1:${port}`;
}

export function wsUrl(port = defaultPort()) {
  return `ws://127.0.0.1:${port}/ws/session`;
}

export async function writeJson(path, data) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(data, null, 2), "utf8");
}

export async function writeText(path, text) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text, "utf8");
}

export async function portFree(port) {
  return new Promise((resolvePromise) => {
    const server = createServer();
    server.once("error", () => resolvePromise(false));
    server.once("listening", () => {
      server.close(() => resolvePromise(true));
    });
    server.listen(port, "127.0.0.1");
  });
}

export async function waitForHealth(url, timeoutMs = 45_000) {
  const start = Date.now();
  let lastErr = "";
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/health`);
      if (res.ok) {
        const body = await res.json();
        if (body?.ok === true) return body;
        lastErr = JSON.stringify(body);
      } else {
        lastErr = `status ${res.status}`;
      }
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server not healthy at ${url}/health (${lastErr})`);
}

export function spawnServer({ port, dataDir, logFile }) {
  const serverCwd = join(REPO_ROOT, "apps", "server");
  const tsxCli = join(
    serverCwd,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "tsx.CMD" : "tsx",
  );
  const child = spawn(
    tsxCli,
    ["src/index.ts"],
    {
      cwd: serverCwd,
      env: {
        ...process.env,
        PORT: String(port),
        HOST: "127.0.0.1",
        DATA_DIR: dataDir,
        LOG_LEVEL: "info",
      },
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
      detached: process.platform !== "win32",
    },
  );
  const logStream = createWriteStream(logFile, { flags: "a" });
  child.stdout?.pipe(logStream);
  child.stderr?.pipe(logStream);
  child.on("error", (err) => {
    logStream.write(`\nspawn error: ${err.message}\n`);
  });
  return child;
}
