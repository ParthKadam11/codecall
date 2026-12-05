import fs from "node:fs";

let seed = 2000;
const elements = [];
const nid = (p) => `${p}_${seed++}`;

function rect(o) {
  const el = {
    id: o.id || nid("r"),
    type: "rectangle",
    x: o.x,
    y: o.y,
    width: o.w,
    height: o.h,
    angle: 0,
    strokeColor: o.stroke || "#1e1e1e",
    backgroundColor: o.fill || "#fff",
    fillStyle: "solid",
    strokeWidth: o.sw || 2,
    strokeStyle: o.dashed ? "dashed" : "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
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

function diamond(o) {
  const el = {
    id: o.id || nid("d"),
    type: "diamond",
    x: o.x,
    y: o.y,
    width: o.w,
    height: o.h,
    angle: 0,
    strokeColor: o.stroke || "#1e1e1e",
    backgroundColor: o.fill || "#fff",
    fillStyle: "solid",
    strokeWidth: 2,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: { type: 2 },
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

function text(o) {
  const lines = String(o.text).split("\n");
  const fontSize = o.size || 14;
  const width = o.w || Math.max(...lines.map((l) => l.length)) * fontSize * 0.52;
  const height = o.h || lines.length * fontSize * 1.3;
  const el = {
    id: o.id || nid("t"),
    type: "text",
    x: o.x,
    y: o.y,
    width,
    height,
    angle: 0,
    strokeColor: o.color || "#1e1e1e",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: seed++,
    versionNonce: seed++,
    isDeleted: false,
    boundElements: null,
    updated: Date.now(),
    link: null,
    locked: false,
    text: o.text,
    fontSize,
    fontFamily: 3,
    textAlign: o.align || "left",
    verticalAlign: "top",
    containerId: null,
    originalText: o.text,
    autoResize: true,
    lineHeight: 1.25,
  };
  elements.push(el);
  return el;
}

function arrow(o) {
  const el = {
    id: o.id || nid("a"),
    type: "arrow",
    x: o.x,
    y: o.y,
    width: o.w,
    height: o.h,
    angle: 0,
    strokeColor: o.stroke || "#343a40",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: o.sw || 2,
    strokeStyle: o.dashed ? "dashed" : "solid",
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
    startArrowhead: o.start || null,
    endArrowhead: o.end === null ? null : o.end || "arrow",
    points: o.points || [
      [0, 0],
      [o.w, o.h],
    ],
  };
  elements.push(el);
  return el;
}

function box(x, y, w, h, title, body, fill, stroke) {
  rect({ x, y, w, h, fill, stroke });
  text({ x: x + 10, y: y + 8, text: title, size: 15, color: "#111", w: w - 20 });
  if (body) {
    text({ x: x + 10, y: y + 30, text: body, size: 12, color: "#333", w: w - 20 });
  }
}

function flowArrow(x1, y1, x2, y2, label, color) {
  const w = x2 - x1;
  const h = y2 - y1;
  arrow({ x: x1, y: y1, w, h, stroke: color || "#495057", sw: 2 });
  if (label) {
    text({
      x: x1 + w / 2 - 40,
      y: y1 + h / 2 - 22,
      text: label,
      size: 11,
      color: color || "#495057",
      w: 120,
    });
  }
}

// ========== TITLE ==========
text({
  x: 40,
  y: 20,
  text: "CodeCall — Data Flow (input → process → output)",
  size: 26,
  color: "#111",
});
text({
  x: 40,
  y: 54,
  text: "Read left → right. Orange labels = data on the wire. Red callouts = why voice feels fast.",
  size: 14,
  color: "#666",
  w: 1000,
});

// ========== LEGEND ==========
rect({ x: 1100, y: 16, w: 280, h: 70, fill: "#fff5f5", stroke: "#fa5252", sw: 1 });
text({
  x: 1112,
  y: 28,
  text: "SPEED LEVERS\nstream early · short answers · flush\nfirst sentence · barge-in kills spend",
  size: 12,
  color: "#c92a2a",
  w: 260,
});

// ========== FLOW 0: INDEX (top strip) ==========
text({ x: 40, y: 100, text: "FLOW 0 — Index once (cache hit = free later)", size: 18, color: "#e67700" });

box(40, 135, 130, 70, "1. User", "paste GitHub URL", "#fff", "#e67700");
flowArrow(175, 170, 210, 170, "HTTPS URL", "#e67700");
box(210, 135, 150, 70, "2. API", "POST /api/repos\nparse + validate", "#fff", "#e67700");
flowArrow(365, 170, 400, 170, "owner/repo", "#e67700");
box(400, 135, 150, 70, "3. GitHub", "resolve SHA\ndownload tarball", "#fff", "#e67700");
flowArrow(555, 170, 590, 170, "tar bytes", "#e67700");
box(590, 135, 160, 70, "4. Unpack", "hostile extract\nno exec / caps", "#fff", "#e67700");
flowArrow(755, 170, 790, 170, "files", "#e67700");
box(790, 135, 160, 70, "5. Index", "FTS + symbols\nsummary meta", "#fff", "#e67700");
flowArrow(955, 170, 990, 170, "repoId", "#e67700");
box(990, 135, 160, 70, "6. Cache", "owner/repo@sha\non disk /data", "#fff4e6", "#e67700");
flowArrow(1155, 170, 1190, 170, "ready", "#e67700");
box(1190, 135, 140, 70, "7. UI", "Session page\ncan talk/text", "#fff", "#e67700");

// ========== FLOW 1: VOICE HOT PATH ==========
text({
  x: 40,
  y: 240,
  text: "FLOW 1 — Voice hot path (this is the speed path)",
  size: 18,
  color: "#1864ab",
});

// Swimlane backgrounds
rect({ x: 30, y: 275, w: 1320, h: 95, fill: "#e7f5ff", stroke: "#74c0ff", sw: 1 });
text({ x: 40, y: 280, text: "BROWSER", size: 12, color: "#1864ab" });

rect({ x: 30, y: 385, w: 1320, h: 95, fill: "#ebfbee", stroke: "#8ce99a", sw: 1 });
text({ x: 40, y: 390, text: "SERVER", size: 12, color: "#2b8a3e" });

rect({ x: 30, y: 495, w: 1320, h: 95, fill: "#f3f0ff", stroke: "#b197fc", sw: 1 });
text({ x: 40, y: 500, text: "VENDORS", size: 12, color: "#5f3dc4" });

// Browser row components
box(70, 300, 140, 55, "Mic", "PCM s16le 16kHz\nchunks", "#fff", "#228be6");
box(280, 300, 150, 55, "WS client", "type: audio\nchunkBase64", "#fff", "#228be6");
box(900, 300, 160, 55, "PcmPlayer", "queue + play\nas chunks arrive", "#fff", "#228be6");
box(1140, 300, 160, 55, "Speaker", "you HEAR answer\n(first audio ASAP)", "#d3f9d8", "#2f9e44");

// Server row
box(280, 410, 150, 55, "Session WS", "proxy PCM\nhold voice slot", "#fff", "#2f9e44");
box(520, 410, 160, 55, "runTextTurn", "tools + LLM\nor stream reply", "#fff", "#2f9e44");
box(740, 410, 170, 55, "sentence-flush", "cut at .?! or\n~100 chars", "#fff3bf", "#f08c00");
box(960, 410, 150, 55, "audio out", "base64 PCM\nto client", "#fff", "#2f9e44");

// Vendor row
box(280, 520, 170, 55, "Deepgram STT", "live WS\npartial → FINAL", "#fff", "#7950f2");
box(520, 520, 160, 55, "Groq LLM", "fast model\n1–2 sentences", "#fff", "#7950f2");
box(740, 520, 170, 55, "Cartesia TTS", "stream PCM\nper flush unit", "#fff", "#7950f2");
box(980, 520, 200, 55, "Repo tools/FTS", "only if needed\n(adds latency)", "#fff", "#7950f2");

// Vertical + horizontal flow arrows for voice IN
flowArrow(215, 325, 275, 325, "PCM", "#228be6");
arrow({ x: 355, y: 355, w: 0, h: 55, stroke: "#228be6" }); // mic path down to session
text({ x: 365, y: 370, text: "WS up", size: 11, color: "#228be6" });
arrow({ x: 355, y: 465, w: 0, h: 55, stroke: "#2f9e44" });
text({ x: 365, y: 480, text: "PCM →", size: 11, color: "#2f9e44" });

// Deepgram returns final
arrow({
  x: 450,
  y: 520,
  w: 90,
  h: -55,
  stroke: "#7950f2",
  points: [
    [0, 0],
    [90, -55],
  ],
});
text({ x: 470, y: 485, text: "FINAL text", size: 11, color: "#7950f2" });

flowArrow(685, 440, 735, 440, "reply", "#2f9e44");
arrow({ x: 825, y: 465, w: 0, h: 55, stroke: "#f08c00" });
text({ x: 835, y: 480, text: "unit", size: 11, color: "#f08c00" });

// Cartesia audio up
arrow({
  x: 860,
  y: 520,
  w: 120,
  h: -55,
  stroke: "#7950f2",
  points: [
    [0, 0],
    [120, -55],
  ],
});
text({ x: 900, y: 485, text: "PCM chunks", size: 11, color: "#7950f2" });

flowArrow(1115, 325, 1135, 325, "", "#2f9e44");

// Tools optional dashed
arrow({
  x: 600,
  y: 465,
  w: 400,
  h: 55,
  stroke: "#adb5bd",
  dashed: true,
  points: [
    [0, 0],
    [200, 0],
    [400, 55],
  ],
});
text({
  x: 700,
  y: 455,
  text: "optional tool round (slower)",
  size: 11,
  color: "#868e96",
});

// ========== LATENCY TIMELINE ==========
text({
  x: 40,
  y: 620,
  text: "LATENCY TIMELINE — no-tool voice (target p50 ~800ms to first audio)",
  size: 18,
  color: "#c92a2a",
});

rect({ x: 40, y: 655, w: 1300, h: 120, fill: "#fff5f5", stroke: "#ffa8a8", sw: 1 });

// timeline bar
rect({ x: 80, y: 710, w: 1200, h: 16, fill: "#ffe3e3", stroke: "#fa5252", sw: 1 });

const marks = [
  { x: 80, label: "t0\nendpoint", note: "Deepgram\nsays you done" },
  { x: 320, label: "t_llm", note: "first LLM\ntoken / answer" },
  { x: 560, label: "flush", note: "first sentence\nor ~100 chars" },
  { x: 820, label: "t_tts", note: "first Cartesia\nPCM chunk" },
  { x: 1100, label: "ear", note: "PcmPlayer\nstarts audio" },
];
for (const m of marks) {
  rect({ x: m.x, y: 706, w: 4, h: 24, fill: "#c92a2a", stroke: "#c92a2a", sw: 1 });
  text({ x: m.x - 10, y: 665, text: m.label, size: 12, color: "#c92a2a", w: 80 });
  text({ x: m.x - 10, y: 735, text: m.note, size: 11, color: "#495057", w: 100 });
}

text({
  x: 80,
  y: 780,
  text: "Measure: t0 (Deepgram final) → first Cartesia audio. Tools path: filler by ~700ms so it never feels silent.",
  size: 13,
  color: "#862e2e",
  w: 1100,
});

// ========== WHY FAST ==========
text({ x: 40, y: 830, text: "WHY IT STAYS FAST (design choices)", size: 18, color: "#111" });

const tips = [
  ["Stream, don't batch", "Mic PCM streams live.\nTTS PCM streams live.\nPlayer queues chunks\nbefore full reply ends."],
  ["Endpointing = t0", "Deepgram decides turn\nend. No waiting for a\nbig upload/file."],
  ["Sentence-flush", "TTS starts on first\nsentence (~.?! / 100\nchars), not whole essay."],
  ["Hard short answers", "System prompt: 1–2\nsentences. Less tokens\n= less TTS $ + latency."],
  ["Warm only in call", "STT socket open for\ncall duration; tear\ndown after end_call."],
  ["Barge-in abort", "User talks over bot →\ncancel LLM/TTS/play.\nStops wasted spend."],
];
tips.forEach((t, i) => {
  const x = 40 + i * 225;
  box(x, 865, 210, 110, t[0], t[1], "#e7f5ff", "#228be6");
});

// ========== FLOW 2: TEXT (cheap) ==========
text({
  x: 40,
  y: 1010,
  text: "FLOW 2 — Text path (same brain, no voice $)",
  size: 18,
  color: "#2b8a3e",
});
box(40, 1050, 140, 70, "User types", "text_message", "#fff", "#2f9e44");
flowArrow(185, 1085, 220, 1085, "", "#2f9e44");
box(220, 1050, 160, 70, "runTextTurn", "tools + Groq\nsame as voice", "#fff", "#2f9e44");
flowArrow(385, 1085, 420, 1085, "", "#2f9e44");
box(420, 1050, 160, 70, "FTS / tools", "grounded cites", "#fff", "#2f9e44");
flowArrow(585, 1085, 620, 1085, "", "#2f9e44");
box(620, 1050, 180, 70, "Transcript UI", "text + cite events\nNO Cartesia", "#d3f9d8", "#2f9e44");
text({
  x: 830,
  y: 1070,
  text: "Use when voice slots full, budget hit,\nor you just prefer typing. Same RAG.",
  size: 13,
  color: "#2b8a3e",
  w: 400,
});

// ========== FLOW 3: RETURN PATH DETAIL ==========
text({
  x: 40,
  y: 1160,
  text: "RETURN PATH DETAIL — how output comes back to you",
  size: 18,
  color: "#5f3dc4",
});

box(40, 1200, 200, 90, "A. Cartesia", "onAudio(pcm chunk)\nmany times per sentence", "#fff", "#7950f2");
arrow({ x: 250, y: 1245, w: 60, h: 0, stroke: "#7950f2" });
box(320, 1200, 220, 90, "B. Server WS", "event type: audio\nmime audio/pcm;rate=16000\nchunkBase64", "#fff", "#2f9e44");
arrow({ x: 550, y: 1245, w: 60, h: 0, stroke: "#2f9e44" });
box(620, 1200, 220, 90, "C. Browser", "session.ts receives\nPcmPlayer.enqueueBase64\nschedule WebAudio", "#fff", "#228be6");
arrow({ x: 850, y: 1245, w: 60, h: 0, stroke: "#228be6" });
box(920, 1200, 200, 90, "D. Your ears", "first chunk plays\nwhile later chunks\nstill generating", "#d3f9d8", "#2f9e44");

arrow({
  x: 1020,
  y: 1295,
  w: -700,
  h: 50,
  stroke: "#fa5252",
  dashed: true,
  points: [
    [0, 0],
    [0, 40],
    [-700, 40],
  ],
});
text({
  x: 400,
  y: 1345,
  text: "barge-in / end_call: AbortSignal → stop TTS + stop player (data stops both ways)",
  size: 13,
  color: "#c92a2a",
  w: 600,
});

// Decision diamond for tools
text({ x: 40, y: 1400, text: "BRANCH — does this turn need tools?", size: 18, color: "#111" });
diamond({ x: 200, y: 1440, w: 140, h: 90, fill: "#fff3bf", stroke: "#f08c00" });
text({ x: 230, y: 1470, text: "tools?", size: 14, color: "#e67700", w: 80 });

box(40, 1455, 130, 60, "No-tool", "FAST path\n~800ms goal", "#d3f9d8", "#2f9e44");
arrow({ x: 175, y: 1485, w: 30, h: 0, stroke: "#2f9e44" });

box(380, 1440, 200, 90, "Yes — tool loop", "list/search/read/find\nfiller speak ~700ms\nthen final TTS", "#fff", "#f08c00");
arrow({ x: 340, y: 1485, w: 35, h: 0, stroke: "#f08c00" });

box(620, 1440, 220, 90, "Budget / slots", "full or $ spent?\ndegrade → text path\n(still answers)", "#fff5f5", "#fa5252");
box(880, 1440, 220, 90, "Fallback path", "no Deepgram/Cartesia?\nWhisper + Piper HTTP\ncolder, labeled slower", "#f3f0ff", "#7950f2");

const doc = {
  type: "excalidraw",
  version: 2,
  source: "https://excalidraw.com",
  elements,
  appState: { gridSize: null, viewBackgroundColor: "#ffffff" },
  files: {},
};

fs.writeFileSync("docs/codecall-data-flow.excalidraw", JSON.stringify(doc, null, 2));
console.log("wrote", elements.length, "elements -> docs/codecall-data-flow.excalidraw");
