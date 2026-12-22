// The visible browser AI Walks drives, and the helpers a demo script gets.
//   ai-walks start | stop
//   require("<plugin>/lib/browser.cjs").run(async ({ page, open, marks, cap, shot, sketch }) => { … });
"use strict";
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { load } = require("./home.cjs");
const { loadConfig } = require("./config.cjs");
const panels = require("./panels-client.cjs");

const ORANGE = "#f97316";
const DEFAULT_MASK = [
  "input[type=password]",
  // Also while "Show password" turns the field into plain text.
  ":is(input[name*=password i],input[id*=password i],input[autocomplete*=password i]):not([type=checkbox],[type=radio],[type=hidden],[type=button],[type=submit])",
  "[data-secret]",
  "[data-ai-walks-mask]",
  "[autocomplete='one-time-code']",
];

/** The browser this project started: { pid, port, id }. `id` is unique per browser, so a reused port is noticed. */
/** Connects to the demo's browser. Playwright's scratch folder goes in ours: left to itself it adds one to the temp folder per screen. */
const connect = (cfg, port) =>
  load("playwright-core").chromium.connectOverCDP(`http://127.0.0.1:${port}`, { artifactsDir: path.join(cfg.out, "artifacts") });

const recordFile = (cfg) => path.join(cfg.out, "browser.json");
const readRecord = (cfg) => {
  try {
    return JSON.parse(fs.readFileSync(recordFile(cfg), "utf8"));
  } catch {
    return null;
  }
};

/** The id of the browser that answers on a port, or null. */
const idAt = (port) =>
  fetch(`http://127.0.0.1:${port}/json/version`)
    .then((r) => r.json())
    .then((v) => new URL(v.webSocketDebuggerUrl).pathname)
    .catch(() => null);

/**
 * The browser to drive: { port, own }, or null when none runs. Without a port in the settings only this project's own
 * browser counts, never another project's. With one, whatever answers there; `own` tells whether we started it.
 */
async function find(cfg) {
  const record = readRecord(cfg);
  const port = cfg.browserPort || record?.port;
  const id = port ? await idAt(port) : null;
  if (!id) return null;
  const own = id === record?.id;
  return own || cfg.browserPort ? { port, own } : null;
}

const isUp = async (cfg) => Boolean(await find(cfg));

/** Marks the start of a demo: "before" pictures are the ones taken earlier than this. */
function newSession(cfg) {
  fs.mkdirSync(cfg.out, { recursive: true });
  fs.writeFileSync(path.join(cfg.out, "session.json"), JSON.stringify({ startedAt: Date.now() }));
}

/** History of screenshots, per page path: <out>/history/<page>/<time>.png. */
const pageKey = (url) => {
  const p = new URL(url).pathname.replace(/\/+$/, "") || "/home";
  return p.replace(/^\//, "").replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 120) || "home";
};

async function start(cfg = loadConfig()) {
  newSession(cfg);
  const running = await find(cfg);
  if (running) return console.log(`browser already running on port ${running.port} (new demo session)`);
  const { chromium } = load("playwright-core");
  fs.mkdirSync(cfg.out, { recursive: true });
  // Maximized by default (not full screen: the menu bar and the taskbar stay); windowSize: [w, h] for a fixed size.
  const size = Array.isArray(cfg.windowSize)
    ? [`--window-size=${cfg.windowSize[0]},${cfg.windowSize[1]}`, "--window-position=0,0"]
    : ["--start-maximized"];
  // Port 0: the browser picks a free one and writes it in its profile folder.
  const profile = path.join(cfg.out, "profile");
  const portFile = path.join(profile, "DevToolsActivePort");
  fs.rmSync(portFile, { force: true });
  const child = spawn(
    chromium.executablePath(),
    [
      `--remote-debugging-port=${cfg.browserPort || 0}`,
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      // Never ask the desktop keyring (nor the macOS keychain): where it is locked, as with automatic login,
      // the browser waits for it and no page loads. The profile is a throwaway one inside the project.
      "--password-store=basic",
      "--use-mock-keychain",
      "--disable-infobars", // hides Chrome for Testing's "only for automated testing" bar
      ...size,
      cfg.appUrl + cfg.startPath,
    ],
    { detached: true, stdio: "ignore" },
  );
  child.unref();
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const port = cfg.browserPort || (fs.existsSync(portFile) && Number(fs.readFileSync(portFile, "utf8").split("\n")[0]));
    const id = port ? await idAt(port) : null;
    if (!id) continue;
    fs.writeFileSync(recordFile(cfg), JSON.stringify({ pid: child.pid, port, id }));
    return console.log(`browser started on port ${port}`);
  }
  console.log("the browser did not start (is one still open from an earlier demo of this project? close it first)");
}

/** Closes only the browser that `start` opened, and the panels. */
async function stop(cfg = loadConfig()) {
  await panels.stop(cfg).catch(() => undefined);
  const running = await find(cfg);
  if (running && !running.own) return console.log("browser: not started by this project's demo, left open");
  if (!running && !readRecord(cfg)) return console.log("browser: not started by ai-walks");
  if (running) {
    const browser = await connect(cfg, running.port);
    const session = await browser.newBrowserCDPSession();
    await session.send("Browser.close").catch(() => undefined);
  }
  fs.rmSync(recordFile(cfg), { force: true });
  console.log("browser stopped");
}

/** Runs in the page: tags every password field for good, so it stays hidden when "Show password" makes it plain text. */
function tagPasswords() {
  if (window.__aiWalksPasswords) return;
  window.__aiWalksPasswords = true;
  const tag = (e) => e.setAttribute("data-ai-walks-mask", "");
  const scan = () => document.querySelectorAll("input[type=password]:not([data-ai-walks-mask])").forEach(tag);
  scan();
  new MutationObserver((changes) => {
    for (const c of changes) if (c.type === "attributes" && /^password$/i.test(c.oldValue || "")) tag(c.target);
    scan();
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["type"], attributeOldValue: true });
}

/** Numbered boxes, drawn in the page so they stay on the part when it moves. See `marks` below. */
async function drawMarks(page, cfg, items) {
  const warnings = [];
  await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
  await page.evaluate(() => {
    document.querySelectorAll(".ai-walks-num").forEach((e) => e.remove());
  });
  const found = [];
  for (const [n, loc, label, side] of items) {
    const el = loc.first();
    if (!(await el.count())) {
      warnings.push(`box ${n} (${label ?? ""}): not found`);
      continue;
    }
    found.push({ n, el, label, side });
  }
  const view = page.viewportSize() ?? (await page.evaluate(() => ({ width: innerWidth, height: innerHeight })));
  const spans = [];
  for (const { el } of found)
    spans.push(
      await el.evaluate((e) => {
        const r = e.getBoundingClientRect();
        return [r.top + scrollY, r.bottom + scrollY];
      }),
    );
  const topBar = cfg.topOffset ?? 90;
  const bottomRoom = 110;
  if (spans.length) {
    const top = Math.min(...spans.map((s) => s[0]));
    const bottom = Math.max(...spans.map((s) => s[1]));
    const room = view.height - topBar - bottomRoom;
    const target = bottom - top <= room ? top - topBar : spans[0][0] - topBar;
    await page.evaluate((y) => window.scrollTo(0, Math.max(0, y)), target);
  }
  await page.waitForTimeout(300);
  const boxes = [];
  for (const { n, el, label, side } of found) {
    const box = await el.boundingBox();
    if (!box || box.width === 0 || box.height === 0) {
      warnings.push(`box ${n} (${label ?? ""}): not visible`);
      continue;
    }
    if (box.width > view.width * 0.95 || box.height > view.height * 0.8)
      warnings.push(`box ${n} (${label ?? ""}): too big (${Math.round(box.width)}x${Math.round(box.height)}): pick a smaller part`);
    if (box.y + box.height < 0 || box.y > view.height) warnings.push(`box ${n} (${label ?? ""}): off screen`);
    else if (box.y + box.height > view.height - 100 && (await page.locator("#ai-walks-cap").count())) {
      await page.evaluate(() => document.getElementById("ai-walks-cap")?.remove());
      warnings.push(`box ${n} (${label ?? ""}): reached the caption, so the caption was hidden`);
    }
    boxes.push({ n, box, label, side });
  }
  await page.evaluate(
    ({ boxes, color, topBar }) => {
      const placed = [];
      const shared = (a, b) =>
        Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
        Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
      const sx = window.scrollX;
      const sy = window.scrollY;
      const W = document.documentElement.clientWidth;
      const H = window.innerHeight;
      // What a label should not cover: the page's text, then its fields and pictures.
      const busy = [];
      const add = (r, weight) => {
        if (r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < H)
          busy.push({ x: r.left + sx, y: r.top + sy, w: r.width, h: r.height, weight });
      };
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const node = walk.currentNode;
        const el = node.parentElement;
        if (!node.data.trim() || !el || el.closest("script,style,noscript,.ai-walks-num")) continue;
        if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) add(r, 1);
      }
      for (const el of document.querySelectorAll("input,select,textarea,img,svg,canvas")) add(el.getBoundingClientRect(), 0.3);
      for (const { n, box, label, side } of boxes) {
        const x = box.x + sx;
        const y = box.y + sy;
        const o = document.createElement("div");
        o.className = "ai-walks-num";
        o.style.cssText = `position:absolute;left:${x - 3}px;top:${y - 3}px;width:${box.width + 6}px;height:${box.height + 6}px;border:2.5px solid ${color};border-radius:8px;z-index:2147483000;pointer-events:none;box-sizing:border-box`;
        document.body.append(o);
        const t = document.createElement("div");
        t.className = "ai-walks-num";
        t.textContent = label ? `${n}  ${label}` : String(n);
        t.style.cssText = `position:absolute;left:0;top:0;background:${color};color:#fff;font:700 12px system-ui,sans-serif;padding:3px 8px;border-radius:999px;z-index:2147483001;pointer-events:none;white-space:nowrap`;
        document.body.append(t);
        const w = t.offsetWidth;
        const h = t.offsetHeight;
        // The usual spots first: on the top border, or above a small part (a tag, a button, a link), at the asked side.
        const small = box.height < 44;
        const left = small ? x - 3 : x + 8;
        const right = x + box.width - 8 - w;
        const columns = side === "right" ? [right, left] : [left, right];
        columns.push(x + (box.width - w) / 2);
        const border = y - h / 2 - 3;
        const above = y - h - 5;
        const below = y + box.height + 5;
        const rows = small ? [above, below] : [border, above, y + box.height - h / 2 + 3, below, y + 4];
        const middle = y + (box.height - h) / 2;
        const spots = rows.flatMap((ly) => columns.map((lx) => [lx, ly]));
        spots.push([x + box.width + 8, middle], [x - w - 8, middle]); // beside the part
        const lowest = sy + Math.min(40, topBar);
        let best = null;
        for (const [px, py] of spots) {
          const lx = Math.max(sx + 4, Math.min(px, sx + W - w - 4));
          const rect = { x: lx, y: py, w, h };
          const own = { x, y, w: box.width, h: box.height };
          const beside = py === middle && shared(rect, own) > 0; // pushed back over the part by the window's edge
          if (py < lowest || py + h > sy + H || beside) continue;
          const cost =
            busy.reduce((sum, b) => sum + shared(rect, b) * b.weight, 0) +
            placed.reduce((sum, p) => sum + shared(rect, p) * 20, 0);
          if (!best || cost < best.cost - 1) best = { rect, cost };
          if (best.cost <= 1) break;
        }
        const { x: lx, y: ly } = best ? best.rect : { x: Math.max(sx + 4, left), y: y + 4 };
        placed.push({ x: lx, y: ly, w, h });
        t.style.left = `${lx}px`;
        t.style.top = `${ly}px`;
      }
    },
    { boxes, color: cfg.color ?? ORANGE, topBar },
  );
  for (const w of warnings) console.log("marks:", w);
  return warnings;
}

/** Tells the panels which parts of the screen to keep clear: the boxes, their labels and the caption. */
async function movePanels(page, cfg) {
  const seen = await page.evaluate(() => ({
    boxes: [...document.querySelectorAll(".ai-walks-num,#ai-walks-cap")].map((e) => {
      const { x, y, width, height } = e.getBoundingClientRect();
      return { x, y, width, height, weight: e.textContent ? 3 : 1 };
    }),
    view: { screenX, screenY, outerWidth, outerHeight, innerWidth, innerHeight },
  }));
  await panels.avoid(cfg, seen.boxes, seen.view).catch(() => undefined); // never fail a screen over this
}

/** A design kept as a web page (.html), as a picture: drawn in a hidden browser, never in the viewer's window. */
async function picture(file, cfg, { selector, width = 1440, height = 900 } = {}) {
  const { chromium } = load("playwright-core");
  const hidden = await chromium.launch({ channel: "chromium" }); // the full browser: setup installs no headless one
  try {
    const page = await hidden.newPage({ viewport: { width, height }, deviceScaleFactor: 1.5 });
    await page.goto(pathToFileURL(file).href);
    await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
    const out = path.join(cfg.out, `design-${path.basename(file).replace(/\W+/g, "-")}.png`);
    await (selector ? page.locator(selector).first() : page).screenshot({ path: out });
    return out;
  } finally {
    await hidden.close();
  }
}

/**
 * Picks the app's page: the first tab on the app's address, else the first ordinary tab. In a browser we did not start,
 * a new tab: the open ones are the user's.
 */
async function pickPage(browser, cfg, own) {
  const pages = browser.contexts().flatMap((c) => c.pages());
  return (
    pages.find((p) => p.url().startsWith(cfg.appUrl)) ||
    (!own && (await browser.contexts()[0].newPage())) ||
    pages.find((p) => /^(https?|file|about):/.test(p.url())) ||
    pages[0]
  );
}

async function run(steps, cfg = loadConfig()) {
  const running = await find(cfg);
  if (!running) {
    console.log('ERROR the browser is not running: run "ai-walks start" first');
    process.exit(1);
  }
  const browser = await connect(cfg, running.port);
  const page = await pickPage(browser, cfg, running.own);
  page.setDefaultTimeout(15000);
  await page.addInitScript(tagPasswords);
  await page.evaluate(tagPasswords).catch(() => undefined);
  const selectors = [...DEFAULT_MASK, ...cfg.mask];
  // Hide every secret on screen; skip one a sketch overlay already covers (a black bar on the sketch would confuse).
  const shot = async (name) => {
    await page.evaluate((sels) => {
      for (const el of document.querySelectorAll(sels.join(","))) {
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (top && top.closest("#ai-walks-sketch")) el.setAttribute("data-ai-walks-covered", "");
        else el.removeAttribute("data-ai-walks-covered");
      }
    }, selectors);
    const mask = [page.locator(`:is(${selectors.join(",")}):not([data-ai-walks-covered])`)];
    const file = path.join(cfg.out, `${name}.png`);
    const buf = await page.screenshot({ path: file, mask, maskColor: "#111827" });
    if (cfg.history !== false && page.url().startsWith(cfg.appUrl)) {
      // Kept for the next demo's "before" view. Only clean pictures: no boxes, caption or sketch on them.
      const clean = await page.evaluate(
        () => !document.querySelector(".ai-walks-num,#ai-walks-cap,#ai-walks-sketch"),
      );
      if (clean) {
        const dir = path.join(cfg.out, "history", pageKey(page.url()));
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, `${Date.now()}.png`), buf);
      }
    }
    return buf;
  };
  /** The latest clean picture of this page from before the current demo session, or null. */
  const before = () => {
    const dir = path.join(cfg.out, "history", pageKey(page.url()));
    const since = (() => {
      try {
        return JSON.parse(fs.readFileSync(path.join(cfg.out, "session.json"), "utf8")).startedAt;
      } catch {
        return Date.now();
      }
    })();
    const files = fs.existsSync(dir)
      ? fs.readdirSync(dir).map((f) => Number(f.replace(".png", ""))).filter((t) => t < since).sort((x, y) => y - x)
      : [];
    return files.length ? { file: path.join(dir, `${files[0]}.png`), takenAt: new Date(files[0]) } : null;
  };
  const onApp = (url) => page.url().startsWith(cfg.appUrl + url.split(/[?#]/)[0]);
  const needsSignIn = async () =>
    cfg.needsSignIn ? cfg.needsSignIn({ page, cfg }) : false;

  const helpers = {
    page,
    cfg,
    shot,
    sleep: (ms) => page.waitForTimeout(ms),
    /** Goes straight to an app page (a path such as "/settings"); signs in only when the app asks. */
    open: async (url) => {
      await page.goto(cfg.appUrl + url);
      if ((!onApp(url) || (await needsSignIn())) && cfg.signIn) {
        await cfg.signIn({ page, cfg });
        await page.goto(cfg.appUrl + url);
      }
      await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => undefined);
    },
    /**
     * Numbered boxes on the parts you talk about: [[1, locator, "label"], [2, locator, "label", "right"]].
     * Clears the earlier boxes, waits for the page to settle, scrolls so every part fits when it can, keeps labels on
     * screen and apart (a small part such as a button gets its label above it), hides the caption when a box reaches
     * it, moves the panels off the boxes, and returns warnings: not found, not visible, too big (the locator is too wide), off screen.
     */
    marks: async (items) => {
      const warnings = await drawMarks(page, cfg, items);
      await movePanels(page, cfg);
      return warnings;
    },
    /** Removes the boxes, the caption and a sketch overlay. */
    clear: () =>
      page.evaluate(() =>
        document.querySelectorAll(".ai-walks-num,#ai-walks-cap,#ai-walks-sketch").forEach((e) => e.remove()),
      ),
    /** One-line caption at the bottom of the page. */
    cap: async (text) => {
      await page.evaluate((value) => {
        let bar = document.getElementById("ai-walks-cap");
        if (!bar) {
          bar = document.createElement("div");
          bar.id = "ai-walks-cap";
          bar.style.cssText =
            "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;width:78%;max-width:1050px;background:#111827;color:#fff;font:600 22px/1.4 system-ui,sans-serif;padding:16px 26px;border-radius:14px;text-align:center;pointer-events:none";
          document.body.appendChild(bar);
        }
        bar.textContent = value;
      }, text);
      await movePanels(page, cfg);
    },
    /**
     * Draws a sketch over the app's content area (cfg.contentSelector, "main" by default), leaving its menu and top
     * bar visible: a cream box with a dashed orange border and a "SKETCH ONLY - NOT BUILT" badge.
     * { title, subtitle, html, footer, note, left, top } — left/top override the measured content area.
     */
    sketch: async ({ title, subtitle = "", html, footer = "", note = "", left, top }) => {
      const area = await page
        .locator(cfg.contentSelector)
        .last()
        .boundingBox()
        .catch(() => null);
      const geo = {
        left: left ?? Math.max(8, Math.round(area?.x ?? 16) + 16),
        top: top ?? Math.max(8, Math.round(area?.y ?? 16) + 10),
      };
      await page.evaluate(
        ({ title, subtitle, html, footer, note, geo }) => {
          document.getElementById("ai-walks-sketch")?.remove();
          const o = document.createElement("div");
          o.id = "ai-walks-sketch";
          o.style.cssText = `position:fixed;left:${geo.left}px;right:16px;top:${geo.top}px;bottom:104px;z-index:2147483000;overflow:hidden;background:#fffdf7;border:2px dashed #f97316;border-radius:10px;padding:16px 22px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;color:#09090b;box-sizing:border-box;display:flex;flex-direction:column`;
          o.innerHTML = `
            <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
              <div style="font-size:25px;font-weight:700">${title}</div>
              <span style="flex:none;background:#f97316;color:#fff;font-size:13px;font-weight:700;height:27px;line-height:27px;padding:0 14px;border-radius:999px">SKETCH ONLY - NOT BUILT</span>
            </div>
            <div style="font-size:14px;color:#6b7280;margin-top:4px">${subtitle}</div>
            <div style="flex:1;min-height:0;margin-top:14px;overflow:hidden">${html}</div>
            <div style="font-size:13px;line-height:1.5;margin-top:8px">${footer}</div>
            <div style="font-size:13px;line-height:1.5;color:#6b7280">${note}</div>`;
          document.body.appendChild(o);
        },
        { title, subtitle, html, footer, note, geo },
      );
    },
    /** The topics panel (its own borderless window): set the list, or highlight topic n. */
    topics: (list, current = 0) => panels.topics(cfg, list, current),
    topic: (n) => panels.topic(cfg, n),
    /**
     * The sketch panel (its own borderless window): an image to compare with the page. An .html design is turned into a
     * picture first; `part` { selector, width, height } picks one piece of it and the window size it is drawn at.
     */
    showSketch: async (file, title, part) => {
      const full = path.resolve(cfg.root, file);
      const image = /\.html?$/i.test(full) ? await picture(full, cfg, part) : full;
      return panels.sketch(cfg, image, title || path.basename(full));
    },
    hideSketch: () => panels.hideSketch(cfg),
    /** Whether an earlier demo kept a picture of this page: { file, takenAt } or null. */
    before,
    /**
     * Shows the previous demo's picture of this page in the sketch panel, tagged BEFORE, to compare with the page now.
     * Take a clean shot first (before boxes or a caption) so the next demo has this version. Returns false when no
     * earlier picture exists.
     */
    showBefore: async (title) => {
      const b = before();
      if (!b) return false;
      const when = b.takenAt.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
      await panels.sketch(cfg, b.file, title || `${new URL(page.url()).pathname} · last demo, ${when}`, "BEFORE");
      return true;
    },
  };
  let failed = false;
  try {
    await steps(helpers);
  } catch (error) {
    failed = true;
    console.log("ERROR", String(error.message).split("\n").slice(0, 6).join("\n"));
    await shot("error").catch(() => undefined);
  }
  console.log("url", page.url());
  process.exit(failed ? 1 : 0); // just leave: the browser stays open for the next screen
}

module.exports = { start, stop, run, isUp, find, DEFAULT_MASK };
