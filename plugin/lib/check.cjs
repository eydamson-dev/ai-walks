// Proves that the downloaded browser and panel app really start on this computer, and says what to do when they don't.
// Run at the end of `setup`, and on its own with `ai-walks check`.
"use strict";
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { home, load } = require("./home.cjs");

const has = (cmd) => spawnSync("sh", ["-c", `command -v ${cmd}`]).status === 0;

/** Linux: shared libraries the program needs and this system does not have. */
function missingLibraries(file) {
  if (process.platform !== "linux") return [];
  const out = spawnSync("ldd", [file], { encoding: "utf8" }).stdout || "";
  return [...out.matchAll(/^\s*(\S+) => not found/gm)].map((m) => m[1]);
}

function librariesAdvice(libs) {
  const list = `Missing system libraries: ${libs.join(", ")}.`;
  if (has("apt-get")) {
    const cli = path.join(home(), "node_modules", "playwright-core", "cli.js");
    return `${list}\nInstall them with:\n  sudo apt-get update && sudo apt-get install -y libgtk-3-0 && sudo "${process.execPath}" "${cli}" install-deps chromium`;
  }
  if (has("dnf")) return `${list}\nInstall them with:\n  sudo dnf install ${libs.map((l) => `'${l}()(64bit)'`).join(" ")}`;
  return `${list}\nInstall the packages that hold them (usually the GTK 3, NSS, ALSA and GBM packages).`;
}

const sandboxBlocked = (log) => /No usable sandbox|SUID sandbox|sandbox_host_linux|setuid_sandbox/i.test(log);

/** Ubuntu 23.10+ lets only programs with an AppArmor profile use the browser sandbox. */
function sandboxAdvice() {
  const profile = [
    "abi <abi/4.0>,",
    "include <tunables/global>",
    `profile ai-walks "${home()}/**" flags=(unconfined) {`,
    "  userns,",
    "}",
  ];
  return [
    "This system does not let the downloaded browser use its sandbox (Ubuntu 23.10 and later do this).",
    "Allow it for AI Walks only, with:",
    `  printf '%s\\n' ${profile.map((l) => `'${l}'`).join(" ")} | sudo tee /etc/apparmor.d/ai-walks >/dev/null && sudo apparmor_parser -r /etc/apparmor.d/ai-walks`,
  ].join("\n");
}

const lastLines = (log) => log.trim().split(/\r?\n/).slice(-4).join("\n");

/** Starts a program; `done(log)` is polled and ends the wait when it returns true. */
async function attempt(file, args, env, done, ms) {
  let log = "";
  let ended = null;
  const child = spawn(file, args, { env, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  child.on("error", (e) => ((log += e.message), (ended = -1)));
  child.on("exit", (code) => (ended = code ?? -1));
  let ok = false;
  for (const until = Date.now() + ms; Date.now() < until; ) {
    ok = await done(log);
    if (ok || ended !== null) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  if (!ok) ok = await done(log);
  if (ended === null) {
    const gone = new Promise((r) => child.on("exit", r));
    child.kill();
    await Promise.race([gone, new Promise((r) => setTimeout(r, 3000))]);
  }
  return { ok, log };
}

/** The browser with its sandbox on and a new profile, exactly what a first demo needs; no window. */
async function checkBrowser() {
  const file = load("playwright-core").chromium.executablePath();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "ai-walks-check-"));
  const server = http.createServer((_, res) => {
    res.setHeader("content-type", "text/html");
    res.end("<title>ai-walks-ok</title>");
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    const loaded = async () => {
      if (!fs.existsSync(portFile)) return false;
      const port = fs.readFileSync(portFile, "utf8").split("\n")[0];
      const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json(), () => []);
      return pages.some((p) => p.title === "ai-walks-ok");
    };
    const args = ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--password-store=basic", "--use-mock-keychain"];
    const url = `http://127.0.0.1:${server.address().port}/`;
    const { ok, log } = await attempt(file, [...args, url], process.env, loaded, 30000);
    if (ok) return null;
    return sandboxBlocked(log) ? sandboxAdvice() : `The browser did not load a page.\n${lastLines(log)}`;
  } finally {
    server.close();
    server.closeAllConnections();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

/** The panel app: opens a hidden window. Needs a desktop, so it is skipped without one. */
async function checkPanels() {
  const file = load("electron");
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) return null;
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const args = [path.join(__dirname, "panels", "check.cjs")];
  if (process.platform === "linux" && env.DISPLAY) args.push("--ozone-platform=x11");
  const { ok, log } = await attempt(file, args, env, (l) => l.includes("ai-walks-ok"), 30000);
  if (ok) return null;
  return sandboxBlocked(log) ? sandboxAdvice() : `The panel app did not start.\n${lastLines(log)}`;
}

/** True when everything starts; prints what to do otherwise. */
async function check() {
  const programs = [load("playwright-core").chromium.executablePath(), load("electron")];
  const libs = [...new Set(programs.flatMap(missingLibraries))];
  if (libs.length) {
    console.log(`check: FAILED\n\n${librariesAdvice(libs)}`);
    return false;
  }
  const problems = new Set();
  for (const [name, run] of [["browser", checkBrowser], ["panels", checkPanels]]) {
    const problem = await run().catch((e) => e.message);
    console.log(`check: ${name} ${problem ? "FAILED" : "ok"}`);
    if (problem) problems.add(problem);
  }
  for (const p of problems) console.log(`\n${p}`);
  return problems.size === 0;
}

module.exports = { check };
