// Starts the panels app (Electron) when needed and sends it commands.
"use strict";
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { load } = require("./home.cjs");

/** Where this project's panels listen: the settings' port, else the free one they picked and wrote down. */
const portFile = (cfg) => path.join(cfg.out, "panels.port");
function port(cfg) {
  if (cfg.panelsPort) return cfg.panelsPort;
  try {
    return Number(fs.readFileSync(portFile(cfg), "utf8")) || null;
  } catch {
    return null;
  }
}
const url = (cfg, p) => `http://127.0.0.1:${port(cfg)}${p}`;

async function call(cfg, p, body, method = "POST") {
  const res = await fetch(url(cfg, p), {
    method,
    headers: { "content-type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.ok === false) throw new Error(`panels: ${json.error || res.status}`);
  return json;
}

/** True when this project's own panels run; another project's on the same port do not count. */
async function isUp(cfg) {
  if (!port(cfg)) return false;
  return call(cfg, "/state", null, "GET").then(
    (s) => s.owner === cfg.out,
    () => false,
  );
}

/** Electron's own binary: the `electron` package exports its path. */
function electronBinary() {
  return load("electron");
}

async function ensure(cfg) {
  if (await isUp(cfg)) return;
  const args = [path.join(__dirname, "panels", "main.cjs")];
  // Wayland decides where windows go and keeps none on top; under XWayland both work.
  if (process.platform === "linux" && process.env.WAYLAND_DISPLAY && !process.env.DEMO_PILOT_NATIVE_WAYLAND)
    args.push("--ozone-platform=x11");
  const env = {
    ...process.env,
    DEMO_PILOT_PANELS_PORT: String(cfg.panelsPort || 0),
    DEMO_PILOT_PANELS_PORT_FILE: portFile(cfg),
    DEMO_PILOT_PANELS_OWNER: cfg.out,
    DEMO_PILOT_PANELS_LAYOUT: JSON.stringify(cfg.panels || {}),
  };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(cfg.out, { recursive: true });
  fs.rmSync(portFile(cfg), { force: true });
  const log = fs.openSync(path.join(cfg.out, "panels.log"), "a");
  const child = spawn(electronBinary(), args, { detached: true, stdio: ["ignore", log, log], env });
  child.unref();
  fs.writeFileSync(path.join(cfg.out, "panels.pid"), String(child.pid));
  for (let i = 0; i < 80 && !(await isUp(cfg)); i++) await new Promise((r) => setTimeout(r, 150));
  if (!(await isUp(cfg))) throw new Error(`the panels did not start (log: ${path.join(cfg.out, "panels.log")})`);
}

module.exports = {
  isUp,
  port,
  ensure,
  topics: async (cfg, list, current = 0, title) => {
    await ensure(cfg);
    return call(cfg, "/topics", { list, current, title });
  },
  topic: async (cfg, n) => {
    await ensure(cfg);
    return call(cfg, "/topic", { n });
  },
  sketch: async (cfg, file, title, tag) => {
    await ensure(cfg);
    return call(cfg, "/sketch", { file, title, tag });
  },
  display: async (cfg, where) => ((await isUp(cfg)) ? call(cfg, "/display", { display: where }) : null),
  pin: async (cfg, panel, pinned) => ((await isUp(cfg)) ? call(cfg, "/pin", { panel, pinned }) : null),
  /** Keeps the panels off these page areas. Does nothing when no panel is open. */
  avoid: async (cfg, boxes, view) => ((await isUp(cfg)) ? call(cfg, "/avoid", { boxes, view }) : null),
  hideSketch: async (cfg) => ((await isUp(cfg)) ? call(cfg, "/hide-sketch") : null),
  state: (cfg) => call(cfg, "/state", null, "GET"),
  stop: async (cfg) => {
    if (await isUp(cfg)) await call(cfg, "/quit");
    for (const f of [portFile(cfg), path.join(cfg.out, "panels.pid")]) fs.rmSync(f, { force: true });
  },
};
