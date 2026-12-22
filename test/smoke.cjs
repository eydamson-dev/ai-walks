// End-to-end check on the sample app: browser, numbered boxes, caption, sketch overlay, secret masking, both panels.
//   node test/smoke.cjs            (needs "demo-pilot setup" once, and a desktop: on Linux CI use xvfb-run)
"use strict";
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const ROOT = path.join(__dirname, "..");
const APP = path.join(ROOT, "examples", "sample-app");
const CLI = path.join(ROOT, "plugin", "bin", "demo-pilot.cjs");
const OUT = path.join(APP, ".runs", "demo-pilot");
const env = { ...process.env, SAMPLE_PORT: "4599" };
const cli = (...args) => execFileSync(process.execPath, [CLI, ...args], { cwd: APP, env, encoding: "utf8" });
const panelsUrl = (out = OUT) => `http://127.0.0.1:${fs.readFileSync(path.join(out, "panels.port"), "utf8")}`;
const OTHER = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "demo-pilot-other-")); // a second project
const other = (...args) => execFileSync(process.execPath, [CLI, ...args], { cwd: OTHER, env, encoding: "utf8" });
const results = [];
const check = (name, fn) => {
  fn();
  results.push(`ok  ${name}`);
};

async function main() {
  const server = spawn(process.execPath, [path.join(__dirname, "serve.cjs"), "4599"], { stdio: "ignore" });
  try {
    await new Promise((r) => setTimeout(r, 500));
    console.log(cli("start").trim());

    const script = path.join(OUT, "smoke-steps.cjs");
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(
      script,
      `require(${JSON.stringify(path.join(ROOT, "plugin", "lib", "browser.cjs"))}).run(async (h) => {
        const { page, open, marks, cap, shot, sketch, clear } = h;
        await open("/");
        const w = await marks([
          [1, page.locator(".cards"), "numbers"],
          [2, page.getByRole("row", { name: /Demo Bakery/ }).locator(".tag"), "paused"],
          [3, page.getByRole("row", { name: /Demo Bakery/ }).getByRole("button"), "open", "right"],
          [4, page.locator("#nothing-here"), "missing"],
        ]);
        await cap("Customers, with three numbered parts.");
        await shot("smoke-marks");
        const boxes = await page.locator("div.demo-pilot-num").count();
        const r = await page.locator("#secret").boundingBox();
        const png = (await page.screenshot({ clip: r, mask: [page.locator("[data-secret]")], maskColor: "#111827" })).toString("base64");
        const masked = await page.evaluate(async (b64) => {
          const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
          const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
          const x = c.getContext("2d"); x.drawImage(img, 0, 0);
          const d = x.getImageData(Math.floor(img.width / 2), Math.floor(img.height / 2), 1, 1).data;
          return [d[0], d[1], d[2]];
        }, png);
        await clear();
        await sketch({ title: "Customers, simpler", subtitle: "Made-up data.", html: "<div style='padding:20px;background:#fff;border:1px solid #e5e7eb;border-radius:8px'>One list, no cards.</div>", footer: "<b>Changed:</b> the cards go." });
        await shot("smoke-sketch");
        const sk = await page.locator("#demo-pilot-sketch").boundingBox();
        const pixel = async (file, pt) => page.evaluate(async ({ b64, pt }) => {
          const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
          const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
          const x = c.getContext("2d"); x.drawImage(img, 0, 0);
          const d = x.getImageData(Math.round(pt.x), Math.round(pt.y), 1, 1).data; return [d[0], d[1], d[2]];
        }, { b64: fs.readFileSync(file).toString("base64"), pt });
        const centre = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        const underSketch = await pixel(${JSON.stringify(path.join(OUT, "smoke-sketch.png"))}, centre);
        const inMarks = await pixel(${JSON.stringify(path.join(OUT, "smoke-marks.png"))}, centre);
        const main = await page.locator("main").boundingBox();
        // A tight form: labels must miss its text, and a password must stay hidden once "Show password" is used.
        await clear();
        await page.evaluate(() => {
          document.body.innerHTML = '<main style="padding:120px 300px;font:16px sans-serif"><div style="width:380px"><b id="h1">Business code</b><br><input id="code" style="width:100%;height:44px;box-sizing:border-box"><div>3 to 8 letters or numbers. Your clinic owner can give it to you, ask them.</div><label id="keep" style="display:block;height:50px">Remember this business code on this device<br>Do not use on shared computers.</label><b>Secret word</b><br><input id="pw" type="password" value="hunter2" style="width:100%;height:44px;box-sizing:border-box"></div></main>';
        });
        await page.waitForTimeout(100);
        await page.evaluate(() => (document.getElementById("pw").type = "text"));
        await marks([
          [1, page.locator("#code"), "Business code"],
          [2, page.locator("#keep"), "Remember on this device", "right"],
          [3, page.locator("#pw"), "Password"],
        ]);
        const hidden = await page.evaluate(() => {
          const labels = [...document.querySelectorAll(".demo-pilot-num")].filter((e) => e.textContent).map((e) => e.getBoundingClientRect());
          const walk = document.createTreeWalker(document.querySelector("main"), NodeFilter.SHOW_TEXT);
          let area = 0;
          while (walk.nextNode()) {
            const range = document.createRange();
            range.selectNodeContents(walk.currentNode);
            for (const r of range.getClientRects()) for (const l of labels)
              area += Math.max(0, Math.min(l.right, r.right) - Math.max(l.left, r.left)) * Math.max(0, Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top));
          }
          return { area, labels: labels.length };
        });
        await shot("smoke-form");
        const pw = await page.locator("#pw").boundingBox();
        const shownPw = await pixel(${JSON.stringify(path.join(OUT, "smoke-form.png"))}, { x: pw.x + 20, y: pw.y + pw.height / 2 });
        const design = ${JSON.stringify(path.join(ROOT, "examples", "shop-cart", "index.html"))};
        await h.showSketch(design, "Cart design", { selector: "#summary" });
        fs.writeFileSync(${JSON.stringify(path.join(OUT, "smoke-result.json"))}, JSON.stringify({ hidden, shownPw, w, boxes, masked, sk, main, underSketch, inMarks }));
      });\nconst fs = require("node:fs");`,
    );
    const runOut = execFileSync(process.execPath, [script], { cwd: APP, env, encoding: "utf8" });
    const r = JSON.parse(fs.readFileSync(path.join(OUT, "smoke-result.json"), "utf8"));

    check("missing part reported", () => assert.ok(r.w.some((x) => /box 4 .*not found/.test(x)), JSON.stringify(r.w)));
    check("three parts boxed, each with a box and a label", () => assert.equal(r.boxes, 6));
    check("secret hidden in screenshots", () => assert.deepEqual(r.masked, [17, 24, 39]));
    check("the real screenshot hides the secret", () => assert.deepEqual(r.inMarks, [17, 24, 39]));
    check("a password stays hidden after Show password", () => assert.deepEqual(r.shownPw, [17, 24, 39]));
    check("labels cover no text on a tight form", () => assert.ok(r.hidden.labels === 3 && r.hidden.area < 2, JSON.stringify(r.hidden)));
    check("an HTML design becomes a picture", () => assert.ok(fs.statSync(path.join(OUT, "design-index-html.png")).size > 5000));
    check("no black bar drawn on top of a sketch", () => assert.notDeepEqual(r.underSketch, [17, 24, 39]));
    check("sketch covers the content area, not the menu", () =>
      assert.ok(r.sk.x >= r.main.x && r.sk.x < r.main.x + 40, `${r.sk.x} vs main ${r.main.x}`));
    check("screenshots written", () =>
      ["smoke-marks.png", "smoke-sketch.png"].forEach((f) => assert.ok(fs.statSync(path.join(OUT, f)).size > 10000, f)));
    check("script reports the url", () => assert.match(runOut, /url http:\/\/127\.0\.0\.1:4599\//));

    cli("topics", "Customers", "Invoices", "Settings");
    const t = await fetch(`${panelsUrl()}/state`).then((x) => x.json());
    check("topics panel shown", () => assert.equal(t.visible?.topics, true));
    cli("topic", "2");
    cli("sketch", path.join(OUT, "smoke-sketch.png"), "Customers sketch");
    const s = await fetch(`${panelsUrl()}/state`).then((x) => x.json());
    check("topic 2 highlighted", () => assert.equal(s.state.topics.current, 2));
    check("sketch panel shown", () => assert.equal(s.visible.sketch, true));
    check("panels stay on top and borderless (bounds known)", () => assert.ok(s.bounds.topics.width > 300));
    check("panels start pinned", () => assert.deepEqual(s.state.pinned, { topics: true, sketch: true }));
    const { place, placePair, corners, covered } = require("../plugin/lib/panels/place.cjs");
    const area = { x: 0, y: 0, width: 1920, height: 1080 };
    const panel = { width: 400, height: 200 };
    const [right, left] = corners(panel, area);
    const atRight = { x: 1400, y: 900, width: 500, height: 150 };
    const atLeft = { x: 0, y: 900, width: 500, height: 150 };
    const put = (obstacles, keep) => place({ size: panel, keep, area, obstacles });
    check("a panel rests in the bottom right corner", () =>
      assert.deepEqual(put([{ x: 0, y: 500, width: 900, height: 90 }]), { x: 1504, y: 864, ...panel }));
    check("a box there sends it to the bottom left", () => assert.deepEqual(put([atRight]), left));
    check("boxes in both corners: the nearest clear spot", () => {
      const r = put([atRight, atLeft]);
      assert.equal(covered(r, [atRight, atLeft]), 0);
      assert.ok(r.x === right.x || r.y === right.y, JSON.stringify(r));
    });
    check("a dragged panel stays while it covers nothing", () => {
      const there = { x: 700, y: 300, ...panel };
      assert.deepEqual(put([atRight], there), there);
      assert.deepEqual(put([{ x: 650, y: 280, width: 300, height: 90 }], there), right);
    });
    check("the pair stays together and clear of the boxes", () => {
      const sizes = { topics: panel, sketch: { width: 400, height: 260 } };
      const run = (obstacles) => placePair({ sizes, area, obstacles });
      const clear = (p, o) => assert.equal(covered(p.topics, o) + covered(p.sketch, o), 0);
      const usual = run([]);
      assert.deepEqual(usual.topics, right);
      assert.equal(usual.sketch.y + 260 + 8, usual.topics.y);
      const moved = run([atRight]);
      clear(moved, [atRight]);
      assert.deepEqual(moved.topics, left);
      const low = [{ x: 0, y: 0, width: 1920, height: 760 }]; // only a low gap is left: side by side
      const beside = run(low);
      clear(beside, low);
      assert.deepEqual(beside.topics, right);
      assert.equal(beside.sketch.y + 260, beside.topics.y + 200);
    });
    check("the open panels touch each other", () =>
      assert.equal(s.bounds.topics.y, s.bounds.sketch.y + s.bounds.sketch.height + 8));
    const size = (large) =>
      fetch(`${panelsUrl()}/size`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ large }),
      }).then((x) => x.json());
    check("the sketch panel is as wide as the topics panel", () => assert.equal(s.bounds.sketch.width, s.bounds.topics.width));
    const big = await size(true);
    check("the sketch panel grows", () => assert.ok(big.large && big.bounds.sketch.width > 700, JSON.stringify(big.bounds)));
    const back = await size(false);
    check("and shrinks back to the same place", () => assert.deepEqual(back.bounds.sketch, s.bounds.sketch));
    const post = (route, body) =>
      fetch(`${panelsUrl()}/${route}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }).then((x) => x.json());
    const min = await post("mini", { panel: "topics", on: true });
    check("a minimized panel is a small button", () => assert.ok(min.mini.topics && min.bounds.topics.width < 160));
    cli("topic", "3");
    const kept = await post("topic", { n: 2 });
    check("it stays minimized on the next topic", () => assert.equal(kept.bounds.topics.width, min.bounds.topics.width));
    const full = await post("mini", { panel: "topics", on: false });
    check("and comes back to its full size", () =>
      assert.deepEqual(
        [full.bounds.topics.width, full.bounds.topics.height],
        [s.bounds.topics.width, s.bounds.topics.height],
      ));
    await post("close", { panel: "topics" });
    const shut = await post("topic", { n: 3 });
    check("a closed panel stays closed on the next topic", () => assert.equal(shut.visible.topics, false));
    cli("topics");
    const again = await post("topic", { n: 2 });
    check("and opens again on request", () => assert.ok(again.visible.topics && again.state.topics.list.length === 3));
    check("the open panels sit on the browser's screen", () => assert.equal(s.display, "main"));
    cli("pin", "sketch", "off");
    const p = await fetch(`${panelsUrl()}/state`).then((x) => x.json());
    check("the sketch panel can be unpinned on its own", () => assert.deepEqual(p.state.pinned, { topics: true, sketch: false }));
    cli("pin", "all", "on");

    // Two projects at once: each has its own browser and panels, and closing one leaves the other alone.
    const OUT2 = path.join(fs.realpathSync(OTHER), ".runs", "demo-pilot");
    fs.copyFileSync(path.join(APP, "demo-pilot.config.cjs"), path.join(OTHER, "demo-pilot.config.cjs"));
    other("start");
    other("topics", "Another project");
    const mine = JSON.parse(fs.readFileSync(path.join(OUT, "browser.json"), "utf8"));
    const theirs = JSON.parse(fs.readFileSync(path.join(OUT2, "browser.json"), "utf8"));
    check("a second project gets its own browser", () => assert.notEqual(mine.port, theirs.port));
    const [a, b] = await Promise.all([panelsUrl(), panelsUrl(OUT2)].map((u) => fetch(`${u}/state`).then((x) => x.json())));
    check("and its own topics panel", () => {
      assert.equal(a.state.topics.list.length, 3);
      assert.deepEqual(b.state.topics.list, ["Another project"]);
    });
    const borrowed = execFileSync(process.execPath, [CLI, "stop"], {
      cwd: OTHER, env: { ...env, DEMO_PILOT_BROWSER_PORT: String(mine.port) }, encoding: "utf8",
    });
    check("stop leaves a browser it did not start", () => assert.match(borrowed, /left open/));
    other("stop");
    const doctor = cli("doctor");
    check("closing one demo leaves the other running", () => {
      assert.match(doctor, /browser   running/);
      assert.match(other("doctor"), /browser   stopped/);
    });
  } finally {
    try {
      other("stop");
    } catch {}
    fs.rmSync(OTHER, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    try {
      console.log(cli("stop").trim());
    } catch (e) {
      console.log("stop failed:", e.message);
    }
    server.kill();
  }
  console.log(results.join("\n"));
  console.log(`\n${results.length} checks passed`);
}

main().catch((e) => {
  console.log(results.join("\n"));
  console.error("FAILED", e.message);
  process.exit(1);
});
