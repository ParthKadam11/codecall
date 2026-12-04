#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import {
  baseUrl,
  defaultPort,
  ensureDirs,
  portFree,
  runId,
  spawnServer,
  waitForHealth,
  writeJson,
} from "./lib.mjs";

const id = runId();
const port = defaultPort();
const paths = await ensureDirs(id);

if (!(await portFree(port))) {
  console.error(
    `Port ${port} is busy. Set CODECALL_VERIFY_PORT to a free port, or cleanup the prior verify run.`,
  );
  process.exit(1);
}

const child = spawnServer({
  port,
  dataDir: paths.dataDir,
  logFile: paths.logFile,
});

await writeFile(paths.pidFile, String(child.pid ?? ""), "utf8");
await writeJson(paths.metaFile, {
  runId: id,
  port,
  pid: child.pid,
  dataDir: paths.dataDir,
  artifacts: paths.artifacts,
  baseUrl: baseUrl(port),
  startedAt: new Date().toISOString(),
});

try {
  const health = await waitForHealth(baseUrl(port));
  await writeJson(`${paths.artifacts}/launch-health.json`, health);
  // Detach so this script can exit while the server keeps running.
  child.unref();
  console.log(
    JSON.stringify(
      {
        ok: true,
        runId: id,
        port,
        pid: child.pid,
        baseUrl: baseUrl(port),
        artifacts: paths.artifacts,
        dataDir: paths.dataDir,
      },
      null,
      2,
    ),
  );
  process.exit(0);
} catch (err) {
  child.kill("SIGTERM");
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}
