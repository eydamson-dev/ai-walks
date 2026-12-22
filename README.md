<p align="center">
  <img src="assets/banner.svg" alt="AI Walks: live AI walkthroughs of your web app. See what your AI built, before your users do." width="100%">
</p>

<p align="center">
  <b>Live AI walkthroughs and demos of your web app, for Claude Code.</b><br>
  Claude opens your app in a real browser, goes through it one screen at a time,<br>
  puts a numbered box on every part it talks about, and writes down what you decide.
</p>

<p align="center">
  <a href="#better-with-voice-optional"><img src="assets/badge-ai-talks.svg" alt="Better with AI Talks (voice, optional)" height="44"></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#skills">Skills</a> ·
  <a href="#the-first-time">The first time</a> ·
  <a href="#during-a-demo">During a demo</a> ·
  <a href="#settings">Settings</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#for-ai-agents">For AI agents</a>
</p>

---

Code review shows you the diff. **It doesn't show you the product.** AI Walks is a plugin for
[Claude Code](https://claude.com/claude-code) that turns "it's done, please review" into a guided tour of your web app.
You watch, ask questions, and say what to keep, change or remove. Works with any web app you can open in a browser.

<p align="center">
  <a href="assets/ai-walks.mp4"><img src="assets/ai-walks-preview.gif" alt="AI Walks on a shopping cart: numbered boxes on the new discount code, a bug found live when the code is used twice, a sketch of the fix, and the topics panel" width="100%"></a>
  <br><sub>A scripted run on a small sample shop: the reviewer asks one question, and it uncovers a bug. <a href="assets/ai-walks.mp4"><b>▶ Watch it with sound</b></a> (about a minute).</sub>
</p>

## Quick start

You need **Claude Code** and **Node.js 22.12 or newer**, on Linux, macOS or Windows.

> Tested on Linux (Fedora KDE, Ubuntu 24.04 desktop) and Windows 11. macOS is built in but not yet tried on a real machine: please report what you find.

**1. Install.** Pick one way.

Option A, one command in your terminal. It installs the plugin and downloads the browser it uses (300 to 500 MB to download, about 1 GB on disk).

```bash
# Linux and macOS
curl -fsSL https://raw.githubusercontent.com/eydamson-dev/ai-walks/main/install.sh | bash
```

```powershell
# Windows (PowerShell)
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://raw.githubusercontent.com/eydamson-dev/ai-walks/main/install.ps1 -UseBasicParsing | iex"
```

Option B, two commands inside Claude Code. The browser downloads by itself before your first demo.

```text
/plugin marketplace add eydamson-dev/ai-walks
/plugin install ai-walks@eydamson
```

**2. Start your app** the way you usually do, for example `npm run dev`.

**3. Open Claude Code in your project** (restart it if it was open during the install) and type:

```text
/ai-walks:demo
```

Or just say *"demo my latest changes"*. You can also name what to show: `/ai-walks:demo the new settings page`.

That's it. The rest of this page explains what happens and how to adjust it.

## Skills

AI Walks adds two skills to Claude Code. You can start each one with its command, or just by asking in your own
words.

| Skill | What it does | Start it with |
|---|---|---|
| **demo** | A live walkthrough of your latest changes: topics, one screen at a time, numbered boxes, before/after, and notes of what you decide. | `/ai-walks:demo`, or *"demo my latest changes"*, *"walk me through the new settings page"* |
| **sketch** | Draws a proposed change over the real page, in your app's own style, marked *SKETCH ONLY - NOT BUILT*. Accepted sketches are saved for whoever builds them. | `/ai-walks:sketch`, or *"draw me how this page should look"*, *"sketch the filters on one line"* |

Both work during a demo and on their own. You can add what you mean after the command, for example
`/ai-walks:demo the checkout flow` or `/ai-walks:sketch a wider search box`.

## The first time

In a project AI Walks hasn't seen before, Claude does three things before the demo starts:

1. **Checks the browser is installed**, and downloads it if not (a few minutes, once per computer).
2. **Creates a small settings file**, `ai-walks.config.cjs`, in your project. It guesses your app's address from your
   project (for example port 5173 for Vite, 8000 for Django) and asks you to confirm it. It also asks whether your app
   has a login; if it does, Claude writes the login steps with you, using a local test account.
3. **Adds `.runs/ai-walks/` to `.gitignore`.** Screenshots and scratch files go there.

Commit the settings file if your team will demo the same app. Next time, the demo starts straight away.

## During a demo

**How it goes:**

1. Claude reads what changed in your project and shows **4 to 8 topics** in a small panel. You say when to start.
2. For each screen, Claude **says what it is about to do**, opens the page, puts **numbered boxes** on the parts it
   talks about, explains them as it would to a new user, and **asks you one question**.
3. You answer. Claude notes your decision and moves to the next screen only when you're ready.
4. At the end, Claude offers to remove any test data it created, closes the browser, and gives you a summary.

**Things you can say at any time:**

| You say | What happens |
|---|---|
| "next" / "go on" | the next screen |
| "go back to topic 2" | it returns to that screen |
| "what is box 3?" | it explains that part |
| "fix this now" / "change it later" / "remove it" | the decision goes into the notes |
| "draw me how it should look" | a sketch over the real page, clearly marked *SKETCH ONLY - NOT BUILT* |
| "how did it look before?" | the previous demo's picture of the same page, beside the current one |
| "put the panels on the other screen" | the panels leave the browser's screen |
| "stop here" | it writes down where it stopped, so the next session can go on |

**What you'll see:**

<p align="center">
  <img src="assets/cockpit.svg" alt="The app maximized with numbered boxes and a caption; in the bottom right corner the 'before' picture above the topics panel" width="100%">
</p>

- **The browser** opens maximized on your main screen.
- **The topics panel** lists the plan; the current topic is lit and finished ones get a tick.
- **The sketch panel** shows a design (an image or an HTML page) to compare with the real screen, or the "before" picture from the last demo.
  It starts small: click the picture to make it large, and click again to shrink it.
  AI Walks keeps those pictures by itself.
- **Both panels float over the browser**, together in the bottom right corner. When a numbered box or the caption is there,
  they move to the bottom left or the nearest free spot, and go back afterwards. Drag one and it stays where you put it,
  as long as it covers no box. If you have a second screen, you can send them there instead. Each panel has a pin (pinned stays on top, unpinned behaves like a normal
  window), a minimize button that turns it into a small button, and a close button. To get a closed one back, just ask.
- **Secrets stay hidden.** Password fields (also after someone clicks "Show password"), anything marked `data-secret`, and anything you list in the settings are
  blacked out in every screenshot, and Claude never reads one aloud.

**Safe by default.** A demo looks; it doesn't change your code. Claude asks before it creates or changes any data, and
gives test records names that start with "Demo" so they're easy to find and remove.

**What you keep:** a notes file with one line per decision, sorted into **fix now**, **change later**, **remove** and
**to decide**, plus any sketches you accepted:

```markdown
## Demo · 2026-12-22
Topics: 1 The new page · 2 Creating an item · 3 Failure case · 4 What the authors asked to check

- **Fix now:** <what is wrong, on which screen, and what it should do instead>.
- **Change later:** <an improvement> (sketch: sketches/<page>.png).
- **To decide:** <an open question, and who decides>.
```

## Better with voice (optional)

<p align="center">
  <a href="https://github.com/eydamson-dev/ai-talks"><img src="assets/with-ai-talks.svg" alt="Better with AI Talks: talk through your demo out loud and interrupt any time" width="100%"></a>
</p>

AI Walks is written to be spoken. Pair it with [AI Talks](https://github.com/eydamson-dev/ai-talks), a voice mode for
Claude Code: Claude talks you through each screen, and you answer out loud ("next", "what is box two?", "fix that now").
You can interrupt it at any time.

It's optional and installed separately. If AI Talks is there, the demo offers it once at the start (*"Want to do this by
voice? Type /talk."*). If it isn't, nothing changes. To install both in one go, add `AI_WALKS_WITH_VOICE=1`:

```bash
curl -fsSL https://raw.githubusercontent.com/eydamson-dev/ai-walks/main/install.sh | AI_WALKS_WITH_VOICE=1 bash
```

AI Talks runs on Linux and Windows; macOS isn't supported yet.

## Settings

`ai-walks.config.cjs` sits in your project root (or in `.claude/`). Claude creates it with you; every line is
optional, so change only what you need.

```js
module.exports = {
  appUrl: "http://localhost:5173",              // your app's address
  startPath: "/",                               // the first page to open
  contentSelector: "main",                      // your page's content area; sketches cover it, not the menu
  dataPrefix: "Demo",                           // test records created in a demo start with this
  mask: ["[data-api-key]"],                     // more things to hide in screenshots (CSS selectors)
  notes: "docs/demos/<id>.md",                  // where decisions are written
  sketches: "docs/demos/sketches/",             // where accepted sketches are saved
  panels: { display: "main", pinned: true },    // "other" puts the panels on your second screen
};
```

If your app has a login, the file also holds a short `signIn` function that Claude writes with you. Keep real
passwords out of it: read them from a file git ignores.

## Troubleshooting

Run this in your project to see what is installed, configured and running:

```bash
node <plugin folder>/bin/ai-walks.cjs doctor
```

(Or ask Claude: *"run the AI Walks doctor"*.)

| Problem | Fix |
|---|---|
| The browser opens the wrong address | change `appUrl` in the settings file |
| "The runtime is not installed yet" | ask Claude to *"set up AI Walks"*, or run the installer again |
| The browser or the panels don't open | run the installer again: at the end it opens both once and tells you what is missing and how to add it (system libraries, or the browser sandbox on Ubuntu) |
| Two demos at the same time | nothing to set: each project gets its own browser and panels, on free ports. `AI_WALKS_BROWSER_PORT` and `AI_WALKS_PANELS_PORT` pick fixed ones |
| The panels hide something you need | unpin them with their pin button, or say "unpin the panels" |
| Linux: the panels don't stay on top | AI Walks runs them through XWayland for this; make sure XWayland is installed |

## Ideas for later

- **Record the demo:** an option, off by default, that saves the demo's page as a video, with the topics and without secrets.
  Sound (your voice and Claude's) would come after that, together with AI Talks.

## Update and remove

**Update:** run the install command again, or run these two and restart Claude Code:

```bash
claude plugin marketplace update eydamson
claude plugin update ai-walks@eydamson
```

**Remove:** the same way as installing, with `uninstall.sh` or `uninstall.ps1` instead of `install.sh` or
`install.ps1`. It closes an open demo, removes the plugin and everything it downloaded, and leaves your projects' settings
and notes alone. On Ubuntu, if you added the sandbox rule, it prints the command that removes it.

## FAQ

**Does it work with my framework?** If your app runs in a browser, yes. AI Walks never touches your code.

**Can it demo a deployed site?** Set `appUrl` to it. Be careful with real data: Claude asks before changing anything.

**Do I need two screens?** No. The panels float over the browser and keep clear of what Claude points at.

**Does it need voice?** No. Typing works the same. Voice is an optional extra: see [Better with voice](#better-with-voice-optional).

**Does anything leave my computer?** AI Walks itself has no account, no server and no tracking; it only downloads its
browser once. Claude does look at the screenshots and page text to explain them, so those go to Anthropic like anything
else you share with Claude Code. Secrets are blacked out in screenshots first (see [Settings](#settings) to add more).

## For AI agents

If you are an AI coding agent asked to install or use AI Walks:

- **Install (non-interactive):** run `install.sh` (or `install.ps1` on Windows) from this repository, or
  `claude plugin marketplace add eydamson-dev/ai-walks && claude plugin install ai-walks@eydamson`. Requires
  Node.js 22.12+.
- **Run a demo:** use the `ai-walks:demo` skill and follow its `SKILL.md`. For a sketch, the `ai-walks:sketch`
  skill.
- **Command line:** `node <plugin root>/bin/ai-walks.cjs <command>`, run from the project being demoed. Commands:
  `setup`, `doctor`, `init`, `start`, `stop`, `topics "<t1>" "<t2>"`, `topic <n>`, `sketch <image> [title]`,
  `hide-sketch`, `screen <other|main>`, `pin <topics|sketch|all> [on|off]`, `panels-stop`. The plugin root is
  `plugin/` inside the marketplace folder that `claude plugin marketplace list --json` reports for `eydamson`.
- **Screens** are short Node scripts that call `require("<plugin root>/lib/browser.cjs").run(async (helpers) => …)`;
  the helpers (`open`, `marks`, `cap`, `shot`, `sketch`, `topics`, `topic`, `showSketch`, `showBefore`, `hideSketch`,
  `clear`) are described in the demo skill.
- **Rules:** one screen per turn; ask before creating or changing data; name test records with the `dataPrefix`;
  never print or read aloud a secret; stop only what AI Walks started (`stop`).

## Try it on the sample app

```bash
git clone https://github.com/eydamson-dev/ai-walks && cd ai-walks
npm run setup      # once
npm test           # starts a sample app, the browser and both panels, checks everything, closes it all
```

## License

MIT. Made for people who would rather see it than read about it.
