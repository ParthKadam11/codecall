import fs from "node:fs";

let seed = 1000;
const nid = (p) => `${p}_${seed++}`;
const elements = [];

function rect(opts) {
  const id = opts.id || nid("r");
  const el = {
    id,
    type: "rectangle",
    x: opts.x,
    y: opts.y,
    width: opts.w,
    height: opts.h,
    angle: 0,
    strokeColor: opts.stroke || "#1e1e1e",
    backgroundColor: opts.fill || "#ffffff",
    fillStyle: "solid",
    strokeWidth: opts.sw || 2,
    strokeStyle: opts.dashed ? "dashed" : "solid",
    roughness: 0,
    opacity: 100,
    groupIds: opts.groupIds || [],
    frameId: null,
    roundness: { type: 3 },
    seed: seed++,
    versionNonce: seed++,
    isDeleted: false,
    boundElements: [],
    updated: Date.now(),
    link: null,
    locked: false,
  };
  elements.push(el);
  return el;
}

function text(opts) {
  const id = opts.id || nid("t");
  const lines = String(opts.text).split("\n");
  const fontSize = opts.size || 16;
  const width =
    opts.w || Math.max(...lines.map((l) => l.length)) * fontSize * 0.55;
  const height = opts.h || lines.length * fontSize * 1.35;
  const el = {
    id,
    type: "text",
    x: opts.x,
    y: opts.y,
    width,
    height,
    angle: 0,
    strokeColor: opts.color || "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: opts.groupIds || [],
    frameId: null,
    roundness: null,
    seed: seed++,
    versionNonce: seed++,
    isDeleted: false,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
    text: opts.text,
    fontSize,
    fontFamily: 3,
    textAlign: opts.align || "left",
    verticalAlign: "top",
    containerId: opts.containerId || null,
    originalText: opts.text,
    autoResize: true,
    lineHeight: 1.25,
  };
  elements.push(el);
  return el;
}

function arrow(opts) {
  const el = {
    id: opts.id || nid("a"),
    type: "arrow",
    x: opts.x,
    y: opts.y,
    width: opts.w,
    height: opts.h,
    angle: 0,
    strokeColor: opts.stroke || "#495057",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: opts.sw || 2,
    strokeStyle: opts.dashed ? "dashed" : "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 2 },
    seed: seed++,
    versionNonce: seed++,
    isDeleted: false,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
    startBinding: null,
    endBinding: null,
    lastCommittedPoint: null,
    startArrowhead: opts.start || null,
    endArrowhead: opts.end || "arrow",
    points: opts.points || [
      [0, 0],
      [opts.w, opts.h],
    ],
  };
  elements.push(el);
  return el;
}

function labeledBox(x, y, w, h, title, body, fill, stroke) {
  rect({ x, y, w, h, fill, stroke });
  text({
    x: x + 12,
    y: y + 10,
    text: title,
    size: 18,
    color: "#111111",
    w: w - 24,
  });
  if (body) {
    text({
      x: x + 12,
      y: y + 36,
      text: body,
      size: 13,
      color: "#333333",
      w: w - 24,
    });
  }
}

text({
  x: 40,
  y: 20,
  text: "CodeCall — System Architecture",
  size: 28,
  color: "#111111",
});
text({
  x: 40,
  y: 56,
  text: "Voice + code-RAG: browser capture/playback · server orchestrator/budgets/cache · hosted STT/LLM/TTS (cold Whisper/Piper fallback)",
  size: 14,
  color: "#555555",
  w: 1100,
});

rect({
  x: 30,
  y: 100,
  w: 1180,
  h: 200,
  fill: "#e7f5ff",
  stroke: "#74c0ff",
  sw: 1,
});
text({
  x: 44,
  y: 108,
  text: "1. BROWSER (apps/web)",
  size: 16,
  color: "#1864ab",
});

rect({
  x: 30,
  y: 320,
  w: 1180,
  h: 280,
  fill: "#ebfbee",
  stroke: "#8ce99a",
  sw: 1,
});
text({
  x: 44,
  y: 328,
  text: "2. SERVER / VPS (apps/server) — API keys never leave here",
  size: 16,
  color: "#2b8a3e",
});

rect({
  x: 30,
  y: 620,
  w: 560,
  h: 220,
  fill: "#fff9db",
  stroke: "#ffe066",
  sw: 1,
});
text({
  x: 44,
  y: 628,
  text: "3. DATA PLANE (disk cache)",
  size: 16,
  color: "#e67700",
});

rect({
  x: 610,
  y: 620,
  w: 600,
  h: 220,
  fill: "#f3f0ff",
  stroke: "#b197fc",
  sw: 1,
});
text({
  x: 624,
  y: 628,
  text: "4. VENDORS / FALLBACK",
  size: 16,
  color: "#5f3dc4",
});

labeledBox(
  50,
  140,
  200,
  130,
  "UI Pages",
  "Home / How / Session\nLoad GitHub URL\nText + hold-to-talk\nTheme, citations",
  "#ffffff",
  "#228be6",
);
labeledBox(
  280,
  140,
  200,
  130,
  "Client libs",
  "mic.ts -> PCM 16k\nplayback.ts queue\nsession.ts WS client\napi.ts HTTP",
  "#ffffff",
  "#228be6",
);
labeledBox(
  510,
  140,
  220,
  130,
  "Session WS client",
  "ClientEvent -> server\nServerEvent <- server\nstate / transcript /\naudio / cite / timing",
  "#ffffff",
  "#228be6",
);
labeledBox(
  760,
  140,
  200,
  130,
  "Barge-in / VAD",
  "Cancel playback\nAbort LLM + TTS\nStop spend ASAP",
  "#ffffff",
  "#228be6",
);
labeledBox(
  990,
  140,
  190,
  130,
  "Shared contracts",
  "packages/shared\nZod WS events\nrepo URL parse",
  "#ffffff",
  "#228be6",
);

labeledBox(
  50,
  360,
  200,
  100,
  "HTTP + WS gateway",
  "Fastify\nGET /health\nPOST /api/repos\nWS /ws/session\nCaddy front door",
  "#ffffff",
  "#2f9e44",
);
labeledBox(
  280,
  360,
  210,
  100,
  "Control plane",
  "budget.ts slots+$\nrateLimit.ts\nmetrics.ts timings\ndegrade -> text",
  "#ffffff",
  "#2f9e44",
);
labeledBox(
  520,
  360,
  230,
  100,
  "Provider router",
  "resolveStt/Tts/Llm\nhosted | fallback | stub\nDeepgram->Whisper\nCartesia->Piper",
  "#ffffff",
  "#2f9e44",
);
labeledBox(
  780,
  360,
  230,
  100,
  "Orchestrator",
  "textTurn tool loop\nspeakText + flush\ntoolFiller ~700ms\nhistory <=12 msgs",
  "#ffffff",
  "#2f9e44",
);
labeledBox(
  1040,
  360,
  140,
  100,
  "Code tools",
  "list_files\nsearch (FTS)\nread_file\nfind_definition",
  "#ffffff",
  "#2f9e44",
);

labeledBox(
  50,
  485,
  280,
  90,
  "Repo ingest",
  "parse URL -> SHA\ntarball download\nhostile unpack\nFTS + symbols + summary",
  "#ffffff",
  "#2f9e44",
);
labeledBox(
  360,
  485,
  280,
  90,
  "Safety",
  "path jail · no exec\nskip binaries/node_modules\nsize/file caps\nTTL + disk LRU",
  "#ffffff",
  "#2f9e44",
);
labeledBox(
  670,
  485,
  250,
  90,
  "Session route",
  "start/end/mute/barge_in\naudio->STT\nfinal->runUtterance\nspeak audio->client",
  "#ffffff",
  "#2f9e44",
);
labeledBox(
  950,
  485,
  230,
  90,
  "Call states",
  "idle -> listening ->\nthinking -> tool_pending\n-> speaking\n(+ queued / error)",
  "#ffffff",
  "#2f9e44",
);

labeledBox(
  50,
  660,
  250,
  150,
  "owner/repo@sha cache",
  "DATA_DIR /data\ntree/ (files)\nfts.sqlite\nsymbols.json\nmeta.json",
  "#ffffff",
  "#f08c00",
);
labeledBox(
  320,
  660,
  240,
  150,
  "Cache policy",
  "Hit: same SHA reuse\nMiss: download+index\nTTL expire\nLRU if over GB cap",
  "#ffffff",
  "#f08c00",
);

labeledBox(
  630,
  660,
  170,
  150,
  "Deepgram",
  "Live STT WS\nPCM in\npartials + final\nendpointing = t0",
  "#ffffff",
  "#7950f2",
);
labeledBox(
  820,
  660,
  170,
  150,
  "Groq LLM",
  "Fast chat + tools\nshort spoken answers\nstream for flush",
  "#ffffff",
  "#7950f2",
);
labeledBox(
  1010,
  660,
  170,
  150,
  "Cartesia",
  "Streaming TTS\nPCM 16k out\nsentence units",
  "#ffffff",
  "#7950f2",
);

text({
  x: 630,
  y: 820,
  text: "Cold fallback (compose profile): Whisper HTTP STT · Piper HTTP TTS — not held to 800ms SLA",
  size: 13,
  color: "#5f3dc4",
  w: 550,
});

text({
  x: 40,
  y: 880,
  text: "FLOW A — Index repo",
  size: 20,
  color: "#111111",
});
rect({ x: 40, y: 920, w: 1150, h: 70, fill: "#f8f9fa", stroke: "#adb5bd" });
text({
  x: 55,
  y: 940,
  text: "Paste URL -> POST /api/repos -> resolve SHA -> tarball -> unpack (hostile) -> FTS + symbols -> cache meta -> UI ready (repoId)",
  size: 15,
  color: "#212529",
  w: 1100,
});

text({
  x: 40,
  y: 1020,
  text: "FLOW B — Voice turn (hot path)",
  size: 20,
  color: "#111111",
});
rect({ x: 40, y: 1060, w: 1150, h: 90, fill: "#f8f9fa", stroke: "#adb5bd" });
text({
  x: 55,
  y: 1075,
  text: "Hold mic -> PCM WS -> Deepgram final -> runTextTurn (tools?) -> sentence-flush -> Cartesia chunks -> playback\nTool delay >~700ms -> filler speak · Barge-in aborts turn · Budget/slot fail -> degrade to text",
  size: 15,
  color: "#212529",
  w: 1100,
});

text({
  x: 40,
  y: 1180,
  text: "FLOW C — Text turn (cheap scale)",
  size: 20,
  color: "#111111",
});
rect({ x: 40, y: 1220, w: 1150, h: 70, fill: "#f8f9fa", stroke: "#adb5bd" });
text({
  x: 55,
  y: 1240,
  text: "text_message -> same tools + LLM + cites + history · no STT/TTS · always available when voice is full/budgeted out",
  size: 15,
  color: "#212529",
  w: 1100,
});

text({
  x: 40,
  y: 1320,
  text: "Is it running correctly? (smoke checklist)",
  size: 20,
  color: "#111111",
});
labeledBox(
  40,
  1360,
  560,
  200,
  "Health / providers",
  "/health -> stt/tts/llm names\ndeepgram+cartesia+groq configured\nbudget snapshot slots\nverify-codecall skill for API proof",
  "#ffffff",
  "#c92a2a",
);
labeledBox(
  630,
  1360,
  560,
  200,
  "Manual E2E",
  "1 Load public repo -> file count\n2 Text: ask where X is -> cite real path\n3 Voice: hear answer (keys set)\n4 Barge-in stops audio\n5 Kill voice budget/slot -> text still works",
  "#ffffff",
  "#c92a2a",
);

arrow({ x: 600, y: 270, w: 0, h: 50, stroke: "#228be6" });
text({ x: 610, y: 280, text: "HTTP + WS", size: 12, color: "#228be6" });
arrow({ x: 200, y: 575, w: 0, h: 45, stroke: "#f08c00" });
text({
  x: 210,
  y: 585,
  text: "read/write cache",
  size: 12,
  color: "#f08c00",
});
arrow({ x: 900, y: 575, w: 0, h: 45, stroke: "#7950f2" });
text({
  x: 910,
  y: 585,
  text: "provider calls",
  size: 12,
  color: "#7950f2",
});

const doc = {
  type: "excalidraw",
  version: 2,
  source: "https://excalidraw.com",
  elements,
  appState: {
    gridSize: null,
    viewBackgroundColor: "#ffffff",
  },
  files: {},
};

fs.writeFileSync(
  "docs/codecall-architecture.excalidraw",
  JSON.stringify(doc, null, 2),
);
console.log("wrote", elements.length, "elements");
