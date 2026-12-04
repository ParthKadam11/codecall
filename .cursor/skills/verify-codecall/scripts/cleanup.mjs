#!/usr/bin/env node
/**
 * Tear down the verify server process and scratch data for a run.
 * Does NOT delete artifacts/ — proof must survive cleanup.
 */
import { spawnSync } from "node:child_process";
import { readFile, rm } from "node:fs/promises";
import { defaultPort, pathsFor, runId, writeJson } from "./lib.mjs";

const id = runId();
const paths = pathsFor(id);
const report = {
  runId: id,
  killedPid: null,
  killedByPort: [],
  removedScratch: false,
  artifactsPreserved: paths.artifacts,
};

async function killPid(pid) {
  if (!pid || Number.isNaN(pid)) return false;
  try {
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } else {
      process.kill(pid, "SIGTERM");
      await new Promise((r) => setTimeout(r, 400));
      try {
        process.kill(pid, 0);
        process.kill(pid, "SIGKILL");
      } catch {
        /* dead */
      }
    }
    return true;
  } catch (err) {
    report.killError = err instanceof Error ? err.message : String(err);
    return false;
  }
}

function pidsListeningOn(port) {
  if (process.platform === "win32") {
    const out = spawnSync("netstat", ["-ano"], { encoding: "utf8" });
    const lines = String(out.stdout || "").split(/\r?\n/);
    const pids = new Set();
    for (const line of lines) {
      if (!line.includes(`:${port}`) || !line.includes("LISTENING")) continue;
      const parts = line.trim().split(/\s+/);
      const pid = Number(parts.at(-1));
      if (pid) pids.add(pid);
    }
    return [...pids];
  }
  const out = spawnSync("lsof", ["-ti", `tcp:${port}`], { encoding: "utf8" });
  return String(out.stdout || "")
    .split(/\s+/)
    .map(Number)
    .filter(Boolean);
}

let metaPort = defaultPort();
try {
  const meta = JSON.parse(await readFile(paths.metaFile, "utf8"));
  metaPort = Number(meta.port) || metaPort;
  const pid = Number(meta.pid ?? (await readFile(paths.pidFile, "utf8")));
  if (await killPid(pid)) report.killedPid = pid;
} catch (err) {
  report.metaError = err instanceof Error ? err.message : String(err);
}

for (const pid of pidsListeningOn(metaPort)) {
  if (await killPid(pid)) report.killedByPort.push(pid);
}

try {
  await rm(paths.scratch, { recursive: true, force: true });
  report.removedScratch = true;
} catch (err) {
  report.scratchError = err instanceof Error ? err.message : String(err);
}

await writeJson(`${paths.artifacts}/cleanup.json`, report);
console.log(JSON.stringify(report, null, 2));
