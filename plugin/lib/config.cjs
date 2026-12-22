// Reads the project's settings: demo-pilot.config.cjs (or .claude/demo-pilot.config.cjs) in the project root.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const NAMES = ["demo-pilot.config.cjs", ".claude/demo-pilot.config.cjs", "demo-pilot.config.js"];

/** The project root: the nearest folder upward with a settings file, else the git root, else the current folder. */
function findRoot(start = process.cwd()) {
  let dir = path.resolve(start);
  let git = null;
  for (;;) {
    if (NAMES.some((n) => fs.existsSync(path.join(dir, n)))) return dir;
    if (!git && fs.existsSync(path.join(dir, ".git"))) git = dir;
    const up = path.dirname(dir);
    if (up === dir) return git || path.resolve(start);
    dir = up;
  }
}

const DEFAULTS = {
  appUrl: "http://localhost:3000",
  startPath: "/",
  outDir: ".runs/demo-pilot",
  // null: each project gets free ports of its own, so two demos can run at once. A number: always that port.
  browserPort: null,
  panelsPort: null,
  windowSize: "maximized", // or [width, height]
  dataPrefix: "Demo",
  contentSelector: "main",
  mask: [],
  notes: null,
  sketches: null,
  signIn: null,
  needsSignIn: null,
};

function loadConfig(root = findRoot()) {
  const file = NAMES.map((n) => path.join(root, n)).find((f) => fs.existsSync(f));
  const own = file ? require(file) : {};
  const cfg = { ...DEFAULTS, ...own, root, file: file || null };
  cfg.appUrl = String(cfg.appUrl).replace(/\/$/, "");
  cfg.out = path.resolve(root, cfg.outDir);
  if (process.env.DEMO_PILOT_BROWSER_PORT) cfg.browserPort = Number(process.env.DEMO_PILOT_BROWSER_PORT);
  if (process.env.DEMO_PILOT_PANELS_PORT) cfg.panelsPort = Number(process.env.DEMO_PILOT_PANELS_PORT);
  return cfg;
}

module.exports = { loadConfig, findRoot, DEFAULTS };
