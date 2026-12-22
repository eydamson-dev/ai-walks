// Where Demo Pilot keeps its own runtime (the browser driver and Electron), outside every project.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const VERSIONS = { "playwright-core": "1.66.1", electron: "45.8.2" };

function home() {
  if (process.env.DEMO_PILOT_HOME) return process.env.DEMO_PILOT_HOME;
  if (process.platform === "win32")
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "demo-pilot");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Caches", "demo-pilot");
  return path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache"), "demo-pilot");
}

// Chromium goes in our own folder too, so the uninstallers remove it and no other Playwright shares it.
// Set before playwright-core loads: it reads this once.
process.env.PLAYWRIGHT_BROWSERS_PATH ||= path.join(home(), "browsers");

function load(name) {
  const req = require("node:module").createRequire(path.join(home(), "package.json"));
  try {
    return req(name);
  } catch {
    throw new Error(`${name} is missing: run "node <plugin>/bin/demo-pilot.cjs setup" once`);
  }
}

function installed() {
  const mods = path.join(home(), "node_modules");
  return (
    Object.keys(VERSIONS).every((n) => fs.existsSync(path.join(mods, n, "package.json"))) &&
    fs.existsSync(path.join(mods, "electron", "path.txt")) &&
    fs.existsSync(load("playwright-core").chromium.executablePath())
  );
}

/** Installs the pinned runtime and the Chromium build that matches it. Safe to run again. */
function setup() {
  const dir = home();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "demo-pilot-runtime", private: true, dependencies: VERSIONS }, null, 2),
  );
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  console.log(`installing into ${dir} …`);
  execFileSync(npm, ["install", "--no-audit", "--no-fund", "--loglevel=error"], {
    cwd: dir,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  // Newer npm versions may skip install scripts: fetch Electron's binary ourselves when it is missing.
  const electron = path.join(dir, "node_modules", "electron");
  if (!fs.existsSync(path.join(electron, "path.txt")))
    execFileSync(process.execPath, [path.join(electron, "install.js")], { cwd: electron, stdio: "inherit" });
  const cli = path.join(dir, "node_modules", "playwright-core", "cli.js");
  execFileSync(process.execPath, [cli, "install", "--no-shell", "chromium"], { cwd: dir, stdio: "inherit" });
  console.log("ready");
}

module.exports = { home, load, installed, setup, VERSIONS };
