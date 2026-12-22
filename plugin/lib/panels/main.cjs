// AI Walks panels: borderless, always-on-top windows beside the browser (Electron main process).
// Started by panels-client.cjs; takes commands on http://127.0.0.1:<port>.
//   POST /topics {list, current, title}   POST /topic {n}   POST /sketch {file, title}   POST /hide-sketch
//   POST /avoid {boxes, view}   POST /quit   GET /state
"use strict";
const { app, BrowserWindow, screen, ipcMain, nativeImage } = require("electron");
const BAR = 44; // the sketch panel's title bar
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { place, placePair, placeBeside, corners } = require("./place.cjs");

const port = Number(process.env.AI_WALKS_PANELS_PORT || 0); // 0: any free one, written to the port file
const owner = process.env.AI_WALKS_PANELS_OWNER || null; // the project these panels belong to
const layout = JSON.parse(process.env.AI_WALKS_PANELS_LAYOUT || "{}");
const linux = process.platform === "linux";
// GNOME announces every window shown without focus ("... is ready") and gives it a dock icon, unless it is a toolbar.
const gnome = linux && /gnome/i.test(process.env.XDG_CURRENT_DESKTOP || "");

if (process.env.AI_WALKS_PANELS_DATA) app.setPath("userData", process.env.AI_WALKS_PANELS_DATA);
app.disableHardwareAcceleration(); // tiny static windows: avoids GPU trouble on remote and virtual displays
app.on("window-all-closed", () => {}); // stay alive between topics

const startPinned = layout.pinned !== false;
const state = {
  topics: { title: "Demo topics", list: [], current: 0 },
  sketch: null,
  pinned: { topics: startPinned, sketch: startPinned },
};
const wins = { topics: null, sketch: null };
const mini = { topics: false, sketch: false }; // minimized to a small button
const MINI = { width: 148, height: 40 };
let topicsSize = { width: layout.topics?.width ?? 400, height: 200 };
let topicsClosed = false; // closed by the viewer: moving to the next topic does not bring it back

/**
 * Where the panels go. Default "main": the browser's screen, floating over it and moving out of the way of the numbered
 * boxes. "other": another screen when there is one, else the main screen.
 */
let display = layout.display === "other" ? "other" : "main";
let avoid = []; // screen areas to keep clear: the numbered boxes, their labels and the caption
function area() {
  const main = screen.getPrimaryDisplay();
  if (display === "main") return main.workArea;
  const other = screen.getAllDisplays().find((d) => d.id !== main.id);
  return (other || main).workArea;
}

/** True when the panels sit on a screen of their own (not over the browser). */
function onOtherScreen() {
  return display === "other" && screen.getAllDisplays().length > 1;
}

const placed = { topics: null, sketch: null }; // where this app last put each panel: { x, y, time }
const dragged = { topics: false, sketch: false }; // moved by the viewer since: it stays there while it covers no box

/** Moves a panel, and remembers the spot to tell the viewer's own moves apart. */
function put(kind, to) {
  const now = wins[kind].getBounds();
  if (["x", "y", "width", "height"].some((k) => to[k] !== now[k])) wins[kind].setBounds(to);
  placed[kind] = { x: to.x, y: to.y, time: Date.now() };
}

/** Notices a panel the viewer dragged. Right after a move of our own the window may still report its old place. */
function noteDrag(kind) {
  const p = placed[kind];
  if (!wins[kind] || !p || (kind === "sketch" && small) || Date.now() - p.time < 500) return;
  const [x, y] = wins[kind].getPosition();
  if (Math.abs(x - p.x) > 4 || Math.abs(y - p.y) > 4) {
    dragged[kind] = true;
    placed[kind] = { x, y, time: 0 };
  }
}

/** New bounds of another size that keep the panel's corner nearest to the screen's own corner. */
function resized(kind, to) {
  const a = area();
  const b = wins[kind].getBounds();
  const right = b.x + b.width / 2 > a.x + a.width / 2;
  const low = b.y + b.height / 2 > a.y + a.height / 2;
  return { ...to, x: right ? b.x + b.width - to.width : b.x, y: low ? b.y + b.height - to.height : b.y };
}

/**
 * Puts the open panels in their default spot.
 * On a screen of their own: one centred column, the topics on top and the sketch below. Over the browser: the bottom
 * right corner (`dodge` then sets them side by side or one above the other, off the numbered boxes).
 * A position from the settings (panels.topics.x/y, panels.sketch.x/y) always wins. Called when a panel opens (`only`
 * that one, over the browser) and on "screen"; a panel the user dragged stays put otherwise.
 */
function arrange(only) {
  const a = area();
  const gap = 16;
  const t = wins.topics;
  const k = wins.sketch;
  if (k) resizeSketch(false);
  const bounds = (kind, x, y) => ({ ...wins[kind].getBounds(), x: layout[kind]?.x ?? x, y: layout[kind]?.y ?? y });
  if (onOtherScreen()) {
    const [tw, th] = t ? t.getSize() : [0, 0];
    const [kw, kh] = k ? k.getSize() : [0, 0];
    const total = th + kh + (t && k ? gap : 0);
    const top = a.y + Math.max(gap, Math.round((a.height - total) / 2));
    const centre = (w) => a.x + Math.round((a.width - w) / 2);
    if (t) put("topics", bounds("topics", centre(tw), top));
    if (k) put("sketch", bounds("sketch", centre(kw), t ? top + th + gap : top));
    return;
  }
  for (const kind of only ? [only] : ["topics", "sketch"]) {
    if (!wins[kind]) continue;
    const [home] = corners(wins[kind].getBounds(), a, gap);
    dragged[kind] = false;
    put(kind, bounds(kind, home.x, home.y));
  }
}

/** The sketch panel's small size: as wide as the topics panel, in the picture's own shape (no empty bands). */
function sketchSize() {
  const width = layout.sketch?.width ?? layout.topics?.width ?? 400;
  const height = layout.sketch?.height ?? Math.round(width / (state.sketch?.ratio || 1.6) + BAR);
  return { width, height: Math.min(height, Math.round(area().height * 0.6)) };
}

let small = null; // where the sketch panel was before a click made it large; null while it is small

/** A click on the picture: large in the middle of the screen, or back to its small size and place. */
function resizeSketch(large) {
  const win = wins.sketch;
  if (!win || mini.sketch || large === Boolean(small)) return;
  if (large) {
    const a = area();
    const ratio = state.sketch?.ratio || 1.6;
    const width = Math.round(Math.min(a.width * 0.9, (a.height * 0.9 - BAR) * ratio));
    const height = Math.round(width / ratio + BAR);
    noteDrag("sketch");
    small = win.getBounds();
    win.setBounds({
      x: a.x + Math.round((a.width - width) / 2),
      y: a.y + Math.round((a.height - height) / 2),
      width,
      height,
    });
    win.moveTop();
  } else {
    const to = small;
    small = null;
    put("sketch", to);
  }
  win.webContents.executeJavaScript(`setLarge(${large})`).catch(() => {});
}

ipcMain.handle("toggle-size", () => {
  resizeSketch(!small);
  if (!small) dodge();
});

/**
 * Over the browser: the open panels sit in the bottom right corner, else the bottom left, and move off the numbered
 * boxes when a corner is not clear; they go back as soon as it is. A panel the viewer dragged stays there while it covers
 * no box. One with a position in the settings never moves; a sketch made large stays until the next click or screen.
 */
function dodge() {
  if (onOtherScreen()) return;
  const base = { area: area(), gap: 16 };
  const fixed = (kind) => layout[kind]?.x != null || layout[kind]?.y != null;
  const free = ["topics", "sketch"].filter((kind) => wins[kind] && !fixed(kind) && !(kind === "sketch" && small));
  free.forEach(noteDrag);
  if (free.length === 2 && !dragged.topics && !dragged.sketch) {
    const to = placePair({ ...base, sizes: { topics: size("topics"), sketch: size("sketch") }, obstacles: avoid });
    put("topics", to.topics);
    put("sketch", to.sketch);
    return;
  }
  free.sort((x, y) => dragged[y] - dragged[x]); // a dragged panel first: the other one goes next to it
  const done = ["topics", "sketch"].filter((kind) => wins[kind] && fixed(kind));
  for (const kind of free) {
    const keep = dragged[kind] ? wins[kind].getBounds() : null;
    const other = small ? null : done[0];
    const args = { ...base, size: size(kind), keep, obstacles: avoid };
    const to = other ? placeBeside({ ...args, other: wins[other].getBounds() }) : place(args);
    if (keep && (to.x !== keep.x || to.y !== keep.y)) dragged[kind] = false; // it was in the way: back to the corners
    put(kind, to);
    done.unshift(kind);
  }
}

/** Pinned: stays above every window. Unpinned: an ordinary window that other windows can cover. */
function setPinned(kind, on) {
  state.pinned[kind] = on;
  const win = wins[kind];
  if (!win) return;
  win.setAlwaysOnTop(on, "floating");
  win.setSkipTaskbar(on); // an unpinned panel can hide behind the browser: give it a taskbar entry to find it
  win.webContents.executeJavaScript(`setPinned(${on})`).catch(() => {});
}

/** A panel's size as it should be now: the small button while minimized. */
function size(kind) {
  if (mini[kind]) return { ...MINI };
  return kind === "sketch" ? sketchSize() : { ...topicsSize };
}

/** Minimizes a panel to a small button, or brings it back. */
async function setMini(kind, on) {
  const win = wins[kind];
  if (!win || mini[kind] === on) return;
  if (kind === "sketch") resizeSketch(false);
  noteDrag(kind);
  mini[kind] = on;
  put(kind, resized(kind, size(kind)));
  await win.webContents.executeJavaScript(`setMini(${on})`);
  if (kind === "topics" && !on) await renderTopics(); // it may have moved on
  if (onOtherScreen()) arrange();
  dodge();
}

const kindOf = (event) => Object.keys(wins).find((k) => wins[k] && wins[k].webContents === event.sender);

function closePanel(kind) {
  if (kind === "topics") topicsClosed = true;
  wins[kind]?.close();
}

ipcMain.handle("mini", (event, on) => setMini(kindOf(event), Boolean(on)));
ipcMain.handle("close", (event) => closePanel(kindOf(event)));

ipcMain.handle("toggle-pin", (event) => {
  const kind = kindOf(event);
  if (kind) setPinned(kind, !state.pinned[kind]);
  return kind ? state.pinned[kind] : null;
});

function makeWindow(kind, bounds) {
  const win = new BrowserWindow({
    ...bounds,
    frame: false,
    ...(gnome && { type: "toolbar" }),
    transparent: !linux, // some Linux compositors draw transparent windows black
    backgroundColor: linux ? "#0b1220" : "#00000000",
    alwaysOnTop: state.pinned[kind],
    skipTaskbar: state.pinned[kind],
    resizable: true,
    hasShadow: !linux,
    show: false,
    title: kind === "topics" ? "AI Walks · topics" : "AI Walks · sketch",
    webPreferences: { sandbox: true, contextIsolation: true, preload: path.join(__dirname, "preload.cjs") },
  });
  if (state.pinned[kind]) win.setAlwaysOnTop(true, "floating");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile(path.join(__dirname, `${kind}.html`));
  win.webContents.on("did-finish-load", () =>
    win.webContents.executeJavaScript(`setPinned(${state.pinned[kind]})`).catch(() => {}),
  );
  win.once("ready-to-show", () => win.showInactive()); // never steal focus from the browser
  win.on("closed", () => {
    wins[kind] = null;
    mini[kind] = dragged[kind] = false;
    placed[kind] = null;
    if (kind === "sketch") state.sketch = small = null;
  });
  return win;
}

async function ready(win) {
  if (win.webContents.isLoading()) await new Promise((r) => win.webContents.once("did-finish-load", r));
}

async function renderTopics() {
  const a = area();
  const width = layout.topics?.width ?? 400;
  const win0 = wins.topics;
  if (!wins.topics)
    wins.topics = makeWindow("topics", {
      width,
      height: 200,
      x: layout.topics?.x ?? a.x + a.width - width - 16,
      y: layout.topics?.y ?? a.y + a.height - 216,
    });
  const fresh = !win0;
  const win = wins.topics;
  await ready(win);
  const height = await win.webContents.executeJavaScript(`render(${JSON.stringify(state.topics)})`);
  if (!mini.topics) {
    noteDrag("topics");
    const [w] = win.getContentSize();
    topicsSize = { width: w, height: Math.min(Math.ceil(height), a.height - 32) };
    win.setContentSize(topicsSize.width, topicsSize.height);
  }
  if (fresh) arrange("topics");
  dodge();
  if (!win.isVisible()) win.showInactive();
}

async function renderSketch() {
  const a = area();
  await setMini("sketch", false); // a new picture is there to be seen
  const { width, height } = sketchSize();
  const win0 = wins.sketch;
  if (win0) {
    // A new picture in an open panel: small again, in the new shape, from the same corner.
    resizeSketch(false);
    noteDrag("sketch");
    put("sketch", resized("sketch", { width, height }));
  }
  if (!wins.sketch)
    wins.sketch = makeWindow("sketch", {
      width,
      height,
      x: layout.sketch?.x ?? a.x + a.width - width - 16,
      y: layout.sketch?.y ?? a.y + a.height - height - 16,
    });
  const fresh = !win0;
  const win = wins.sketch;
  if (fresh) arrange("sketch");
  dodge();
  await ready(win);
  await win.webContents.executeJavaScript(
    `render(${JSON.stringify({ src: pathToFileURL(state.sketch.file).href, title: state.sketch.title, tag: state.sketch.tag })})`,
  );
  if (!win.isVisible()) win.showInactive();
}

const routes = {
  "POST /topics": async (b) => {
    // No list: show the panel again as it was.
    if (b.list?.length)
      state.topics = { title: b.title || state.topics.title, list: b.list, current: Number(b.current) || 0 };
    topicsClosed = false;
    await setMini("topics", false);
    await renderTopics();
  },
  "POST /topic": async (b) => {
    state.topics.current = Number(b.n) || 0;
    if (!topicsClosed) await renderTopics();
  },
  "POST /sketch": async (b) => {
    if (!fs.existsSync(b.file)) throw new Error(`no such image: ${b.file}`);
    const size = nativeImage.createFromPath(b.file).getSize();
    const ratio = size.width && size.height ? size.width / size.height : 1.6;
    state.sketch = { file: b.file, title: b.title || path.basename(b.file), tag: b.tag || "SKETCH", ratio };
    await renderSketch();
    if (onOtherScreen()) arrange();
  },
  "POST /display": async (b) => {
    display = b.display === "main" ? "main" : "other";
    arrange();
    dodge();
    return { display, screens: screen.getAllDisplays().length };
  },
  /** boxes: page areas {x, y, width, height, weight}; view: the browser window's place and size, as the page sees it. */
  "POST /avoid": async (b) => {
    const v = b.view || {};
    const a = screen.getPrimaryDisplay().workArea;
    // Wayland does not tell a page where its window is: a window as large as the work area is the maximized one.
    const full = Math.abs(v.outerWidth - a.width) < 40 && Math.abs(v.outerHeight - a.height) < 40;
    const left = (full ? a.x : v.screenX || 0) + (v.outerWidth - v.innerWidth) / 2 || 0;
    const top = (full ? a.y : v.screenY || 0) + (v.outerHeight - v.innerHeight) || 0;
    resizeSketch(false); // a new screen: out of the way again
    avoid = (b.boxes || []).map((r) => ({ ...r, x: r.x + left, y: r.y + top }));
    dodge();
    return { avoid };
  },
  "POST /pin": async (b) => {
    const kinds = b.panel === "topics" || b.panel === "sketch" ? [b.panel] : ["topics", "sketch"];
    for (const k of kinds) setPinned(k, b.pinned !== false);
  },
  "POST /mini": async (b) => setMini(b.panel, Boolean(b.on)),
  "POST /close": async (b) => closePanel(b.panel),
  "POST /size": async (b) => {
    resizeSketch(Boolean(b.large));
    dodge();
  },
  "POST /hide-sketch": async () => {
    wins.sketch?.close();
  },
  "POST /quit": async () => {
    setTimeout(() => app.exit(0), 50);
  },
  "GET /state": async () => ({}),
};

function body(req) {
  return new Promise((resolve) => {
    let s = "";
    req.on("data", (c) => (s += c));
    req.on("end", () => {
      try {
        resolve(s ? JSON.parse(s) : {});
      } catch {
        resolve({});
      }
    });
  });
}

app.whenReady().then(() => {
  const server = http.createServer(async (req, res) => {
    const route = routes[`${req.method} ${req.url}`];
    res.setHeader("content-type", "application/json");
    if (!route) return res.writeHead(404).end('{"error":"not found"}');
    try {
      const extra = (await route(await body(req))) || {};
      const visible = Object.fromEntries(Object.entries(wins).map(([k, w]) => [k, Boolean(w && w.isVisible())]));
      const bounds = Object.fromEntries(Object.entries(wins).map(([k, w]) => [k, w ? w.getBounds() : null]));
      const screens = screen.getAllDisplays().length;
      res.end(JSON.stringify({ ok: true, owner, large: Boolean(small), mini, display, screens, ...extra, state, visible, bounds, platform: process.platform }));
    } catch (e) {
      res.writeHead(500).end(JSON.stringify({ ok: false, error: String(e.message) }));
    }
  });
  server.on("error", () => app.exit(1)); // the port is taken: another panels app already runs
  server.listen(port, "127.0.0.1", () => {
    const file = process.env.AI_WALKS_PANELS_PORT_FILE;
    if (file) fs.writeFileSync(file, String(server.address().port));
  });
});
