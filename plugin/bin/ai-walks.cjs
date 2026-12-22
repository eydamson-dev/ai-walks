#!/usr/bin/env node
// AI Walks command line. Run it from the project you demo (it finds ai-walks.config.cjs upward).
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const home = require("../lib/home.cjs");
const { loadConfig } = require("../lib/config.cjs");

const HELP = `ai-walks <command>

  setup                       install the browser driver, Chromium and Electron (once per computer)
  check                       open the browser and the panel app once, and say what is missing on this computer
  doctor                      show the runtime, the project settings and what is running
  init                        write a starter ai-walks.config.cjs in this project
  start                       open the visible browser on the app
  stop                        close the browser and the panels that ai-walks opened
  topics "<t1>" "<t2>" …      show the topics panel (without topics: show it again after it was closed)
  topic <n>                   highlight topic n (earlier ones get a tick)
  sketch <image> [title]      show an image in the sketch panel, to compare with the page
  hide-sketch                 close the sketch panel
  screen <other|main>         move the panels to another screen, or the browser's screen (the default)
  pin <topics|sketch|all> [on|off]   keep a panel on top (on), or let other windows cover it (off)
  panels-stop                 close both panels

Screens are driven by small scripts: see the demo skill, or
  require("${path.join(__dirname, "..", "lib", "browser.cjs").replace(/\\/g, "/")}").run(async ({ open, marks, cap, shot }) => { … })`;

const STARTER = `// AI Walks settings for this project. https://github.com/eydamson-dev/ai-walks
module.exports = {
  appUrl: "http://localhost:3000", // the app you demo
  startPath: "/", // first page the browser opens
  contentSelector: "main", // the page's content area: sketches cover it and leave the menu visible
  dataPrefix: "Demo", // made-up records created during a demo start with this
  panels: { display: "main", pinned: true }, // over the browser, clear of the boxes; "other": another screen
  mask: [], // extra CSS selectors hidden in screenshots (passwords and [data-secret] always are)
  notes: "docs/demos/<id>.md", // where demo decisions are written (<id> is what you demo)
  sketches: "docs/demos/sketches/", // where accepted sketches are saved
  // Return true when the page shows your login (optional: a page outside the requested path also counts).
  // needsSignIn: async ({ page }) => page.url().includes("/login"),
  // Sign in with a local development user. Never put a real password here: read it from a git-ignored file.
  // signIn: async ({ page, cfg }) => {
  //   await page.goto(cfg.appUrl + "/login");
  //   await page.getByLabel("Email").fill("demo@example.test");
  //   await page.getByLabel("Password").fill(require("fs").readFileSync(".demo-password", "utf8").trim());
  //   await page.getByRole("button", { name: "Sign in" }).click();
  //   await page.waitForURL((u) => !u.pathname.startsWith("/login"));
  // },
};
`;

// A best guess at the app's address, from the project's own files. Claude confirms it with the user.
function guessAppUrl(root) {
  const read = (f) => { try { return fs.readFileSync(path.join(root, f), "utf8"); } catch { return ""; } };
  const pkgText = read("package.json");
  let pkg = {};
  try { pkg = JSON.parse(pkgText || "{}"); } catch {}
  const scripts = pkg.scripts || {};
  const dev = [scripts.dev, scripts.start, scripts.serve].filter(Boolean).join(" ");
  const port = dev.match(/(?:--port[= ]|-p |PORT=)(\d{2,5})/);
  if (port) return { url: `http://localhost:${port[1]}`, why: "the dev script's port" };
  const envPort = (read(".env") + "\n" + read(".env.example")).match(/^\s*PORT\s*=\s*(\d{2,5})/m);
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const known = [
    ["next", 3000], ["nuxt", 3000], ["react-scripts", 3000], ["@remix-run/dev", 3000], ["astro", 4321],
    ["@angular/cli", 4200], ["@sveltejs/kit", 5173], ["vite", 5173], ["gatsby", 8000], ["@vue/cli-service", 8080],
  ].find(([name]) => deps[name]);
  if (known) return { url: `http://localhost:${known[1]}`, why: `${known[0]}'s default port` };
  if (envPort) return { url: `http://localhost:${envPort[1]}`, why: "PORT in .env" };
  if (fs.existsSync(path.join(root, "manage.py"))) return { url: "http://localhost:8000", why: "Django's default port" };
  if (fs.existsSync(path.join(root, "artisan"))) return { url: "http://localhost:8000", why: "Laravel's default port" };
  if (/\brails\b/.test(read("Gemfile"))) return { url: "http://localhost:3000", why: "Rails's default port" };
  if (/\bflask\b/i.test(read("requirements.txt") + read("pyproject.toml"))) return { url: "http://localhost:5000", why: "Flask's default port" };
  return { url: "http://localhost:3000", why: "a common default; nothing in the project said" };
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === "setup" || cmd === "check") {
    if (cmd === "setup") home.setup();
    if (!(await require("../lib/check.cjs").check())) process.exit(1);
    return console.log("ready");
  }
  if (cmd === "init") {
    const file = path.join(process.cwd(), "ai-walks.config.cjs");
    if (fs.existsSync(file)) return console.log(`${file} already exists`);
    const guess = guessAppUrl(process.cwd());
    fs.writeFileSync(file, STARTER.replace('appUrl: "http://localhost:3000", // the app you demo',
      `appUrl: "${guess.url}", // the app you demo (guessed from ${guess.why}: check it)`));
    console.log(`app address guessed: ${guess.url} (${guess.why}). Change appUrl if it is wrong.`);
    const ignore = path.join(process.cwd(), ".gitignore");
    const has = fs.existsSync(ignore) && fs.readFileSync(ignore, "utf8").split(/\r?\n/).includes(".runs/ai-walks/");
    if (!has) fs.appendFileSync(ignore, `${fs.existsSync(ignore) ? "\n" : ""}# AI Walks: scripts, screenshots, browser profile\n.runs/ai-walks/\n`);
    return console.log(`wrote ${file}${has ? "" : " and added .runs/ai-walks/ to .gitignore"}`);
  }
  if (!cmd || cmd === "help" || cmd === "--help") return console.log(HELP);
  const cfg = loadConfig();
  const browser = require("../lib/browser.cjs");
  const panels = require("../lib/panels-client.cjs");
  const need = () => {
    if (!home.installed()) {
      console.log('The runtime is not installed yet: run "ai-walks setup" once.');
      process.exit(1);
    }
  };
  switch (cmd) {
    case "doctor": {
      console.log(`runtime   ${home.home()} ${home.installed() ? "(installed)" : "(missing: run setup)"}`);
      console.log(`project   ${cfg.root}`);
      console.log(`settings  ${cfg.file || "none (defaults; run init)"}`);
      console.log(`app       ${cfg.appUrl}${cfg.startPath}`);
      console.log(`sign-in   ${cfg.signIn ? "custom" : "none"}`);
      const found = await browser.find(cfg);
      console.log(`browser   ${found ? `running (port ${found.port}${found.own ? "" : ", not started by this demo"})` : "stopped"}`);
      console.log(`panels    ${(await panels.isUp(cfg)) ? `running (port ${panels.port(cfg)})` : "stopped"}`);
      const app = await fetch(cfg.appUrl).then((r) => `answers ${r.status}`, () => "does not answer");
      return console.log(`app check ${app}`);
    }
    case "start":
      need();
      return browser.start(cfg);
    case "stop":
      return browser.stop(cfg);
    case "topics":
      need();
      return report(await panels.topics(cfg, args, 0));
    case "topic":
      need();
      return report(await panels.topic(cfg, Number(args[0])));
    case "sketch":
      need();
      return report(await panels.sketch(cfg, path.resolve(args[0]), args.slice(1).join(" ") || undefined));
    case "screen": {
      const r = await panels.display(cfg, args[0]);
      return console.log(r ? `panels on the ${r.display} screen (${r.screens} screen${r.screens > 1 ? "s" : ""})` : "panels are not running");
    }
    case "pin": {
      const r = await panels.pin(cfg, args[0] || "all", args[1] !== "off");
      return console.log(r ? `pinned: ${JSON.stringify(r.state.pinned)}` : "panels are not running");
    }
    case "hide-sketch":
      await panels.hideSketch(cfg);
      return console.log("sketch panel closed");
    case "panels-stop":
      await panels.stop(cfg);
      return console.log("panels closed");
    default:
      console.log(HELP);
      process.exit(1);
  }
}

function report(r) {
  const shown = Object.entries(r.visible || {})
    .filter(([, v]) => v)
    .map(([k]) => k);
  console.log(`panels shown: ${shown.join(", ") || "none"}`);
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error("ERROR", e.message);
    process.exit(1);
  },
);
