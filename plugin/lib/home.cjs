// Where AI Walks keeps its own runtime (the browser driver and Electron), outside every project.
"use strict";
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, execSync } = require("node:child_process");

const VERSIONS = { "playwright-core": "1.66.1", electron: "45.8.2" };

function home() {
  if (process.env.AI_WALKS_HOME) return process.env.AI_WALKS_HOME;
  if (process.platform === "win32")
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "ai-walks");
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Caches", "ai-walks");
  return path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), ".cache"), "ai-walks");
}

// Chromium goes in our own folder too, so the uninstallers remove it and no other Playwright shares it.
// Set before playwright-core loads: it reads this once.
process.env.PLAYWRIGHT_BROWSERS_PATH ||= path.join(home(), "browsers");
// On Linux the browser keeps crash reports in ~/.config whatever its profile is: keep those with us too.
if (process.platform === "linux") process.env.CHROME_CONFIG_HOME ||= path.join(home(), "config");
// The panel app's own data (Electron would use a shared "Electron" folder that no uninstaller may delete).
process.env.AI_WALKS_PANELS_DATA ||= path.join(home(), "panels-data");

function load(name) {
  const req = require("node:module").createRequire(path.join(home(), "package.json"));
  try {
    return req(name);
  } catch {
    throw new Error(`${name} is missing: run "node <plugin>/bin/ai-walks.cjs setup" once`);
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

// Electron's own install.js unzips with a native module that needs the Visual C++ runtime, which a fresh Windows
// does not have. Same download and checksums, unpacked with the tar that ships with Windows (Git's cannot read zip).
const UNPACK_ON_WINDOWS = `
  const fs = require("node:fs"), path = require("node:path"), { execFileSync } = require("node:child_process");
  const { downloadArtifact } = require("@electron/get");
  const version = require("./package.json").version;
  downloadArtifact({ version, cacheRoot: process.env.electron_config_cache, artifactName: "electron", checksums: require("./checksums.json"), platform: "win32", arch: process.arch })
    .then((zip) => {
      fs.rmSync("dist", { recursive: true, force: true });
      fs.mkdirSync("dist");
      execFileSync(path.join(process.env.SystemRoot || "C:/Windows", "System32", "tar.exe"), ["-xf", zip, "-C", "dist"], { stdio: "inherit" });
      fs.writeFileSync("path.txt", "electron.exe");
    })
    .catch((e) => { console.error(e); process.exit(1); });
`;

/** Installs the pinned runtime and the Chromium build that matches it. Safe to run again. */
function setup() {
  const dir = home();
  const win = process.platform === "win32";
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "ai-walks-runtime", private: true, dependencies: VERSIONS }, null, 2),
  );
  console.log(`installing into ${dir} …`);
  // Electron keeps its zip in a cache of its own: put that here and drop it, so nothing stays after uninstalling.
  const cache = path.join(dir, "download");
  const env = { ...process.env, electron_config_cache: cache };
  // Through the shell: npm is a .cmd file on Windows. There we unpack Electron ourselves (see below).
  execSync(`npm install --no-audit --no-fund --loglevel=error${win ? " --ignore-scripts" : ""}`, { cwd: dir, stdio: "inherit", env });
  // Newer npm versions may skip install scripts: fetch Electron's binary ourselves when it is missing.
  const electron = path.join(dir, "node_modules", "electron");
  if (!fs.existsSync(path.join(electron, "path.txt")))
    execFileSync(process.execPath, win ? ["-e", UNPACK_ON_WINDOWS] : [path.join(electron, "install.js")], {
      cwd: electron,
      stdio: "inherit",
      env,
    });
  fs.rmSync(cache, { recursive: true, force: true });
  const cli = path.join(dir, "node_modules", "playwright-core", "cli.js");
  execFileSync(process.execPath, [cli, "install", "--no-shell", "chromium"], { cwd: dir, stdio: "inherit" });
  // Chrome's own installer gives its sandbox read access to the browser's folder; an unpacked zip has none, and the
  // first page on a new profile then never loads. S-1-15-2-2 = "all restricted application packages".
  if (win) {
    const folder = path.dirname(load("playwright-core").chromium.executablePath());
    const icacls = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "icacls.exe");
    execFileSync(icacls, [folder, "/grant", "*S-1-15-2-2:(OI)(CI)(RX)"], { stdio: ["ignore", "ignore", "inherit"] });
  }
  console.log("downloaded");
}

module.exports = { home, load, installed, setup, VERSIONS };
