---
name: demo
description: Give a live, spoken-style demo of new work in a visible browser, one screen at a time, and record the viewer's decisions. Numbered boxes on every part discussed, a topics panel, and sketches or the previous version beside the page. Use when the user asks to demo, show, present or walk through new work in a web app, or types /demo.
argument-hint: "<what to demo; empty = the latest changes>"
---

# Demo Pilot: demo

Target: **$ARGUMENTS**. Empty: the latest changes in the project (in git: the current branch against its base). Unclear (several candidates, or no new work
found): ask one short question.

The viewer sees what was built, asks questions and decides what to keep, change or
remove. Starting a demo approves using the app on this computer's development setup. It approves nothing else: no code
changes, no deletion of data, nothing sent outside this computer.

**Tool.** `T = node <this skill's base directory>/../../bin/demo-pilot.cjs`, run from the project. `T doctor` shows the
runtime, the project settings and what is running; `T setup` installs the runtime once per computer; `T init` writes a
starter `demo-pilot.config.cjs` (app address, sign-in, where notes go). Screens are driven by small scripts in the
project's demo folder (the settings' `outDir`, default `.runs/demo-pilot/`, git-ignored):

```js
require("<this skill's base directory>/../../lib/browser.cjs").run(async ({ page, open, marks, cap, shot, sketch,
  topics, topic, showSketch, showBefore, hideSketch, clear }) => {
  await open("/some-page");                       // straight to the page; signs in only when the app asks
  await shot("3-page-clean");                     // a clean picture first: the next demo's "before"
  await showBefore();                             // last demo's picture of this page in the side panel, if any
  await marks([[1, page.locator("<first part>"), "label"], [2, page.locator("<second part>"), "label", "right"]]);
  await cap("One line about this screen.");
  await shot("3-page");
});
```

## Prepare (one short message, then the first screen)

1. Find what is new: whatever the project has (recent changes, a change request or its description, a plan, release
   notes; the project's own instructions, e.g. `AGENTS.md` or `CLAUDE.md`, may name them), or ask the user. Note what
   the authors ask reviewers to check.
2. Check the app runs this code, as the project's instructions say. Start only what is missing. Never reset or wipe
   data.
3. `T doctor`; if the runtime is missing, `T setup`; if there are no settings, `T init` (it guesses the app address from
   the project) and confirm the address with the user; ask whether the app has a login, and add the sign-in only then. Then `T start`: the browser opens maximized on the main screen.
4. **Voice (optional).** If the session says voice mode is active, keep every reply short and spoken: no lists, code
   or paths. Otherwise, if the AI Talks `talk` skill is available, offer it once in one line ("Want to do this by
   voice? Type /talk.") and go on either way. If it is not available, say nothing about voice.
5. Make 4 to 8 topics: the new work in the order a new user meets it, one failure case, then what the authors asked
   to check (skip what does not apply). Show them with `T topics "…" "…"` (a borderless panel over the browser; it moves off the boxes by itself) and say them
   in one sentence. Ask to start.

## Each screen

1. **Say what you are about to do, then do it.** One screen per turn; do not click ahead: in a voice call the user hears
   you only when your turn ends. Move the topics panel along with `topic(n)` (earlier topics get a tick).
2. **Boxes, always.** `marks` puts a numbered orange box on every part you talk about, without being asked. It waits for
   the page, scrolls so the parts fit, keeps labels readable and apart, and prints warnings (not found, not visible,
   too big, off screen). **Look at the screenshot** before you speak; fix a box on the wrong area (pick the nearest
   card or row instead of a whole page section) and redraw. Refer to parts by number: "box two".
3. **Compare.** When the screen has a sketch or design (the settings' `sketches` folder, or an image the user gives),
   open it with `showSketch(file)` (an `.html` design works too: `showSketch(file, title, { selector })` shows one part of
   it) and say plainly how the built screen differs. With no sketch, `showBefore()` shows
   the previous demo's picture of the same page (tagged BEFORE): say what changed. Close it with `hideSketch()` when
   the next screen has nothing to compare.
4. Explain in short, plain sentences, as to a new user: what it is for, what the columns and buttons do, an example.
   No file names or code words.
5. End with one question and wait for the answer before the next click.

**Panels on request.** "Put the panels on the other screen": `T screen other` (`T screen main` to bring them back over the browser). "Unpin" or "pin" a panel: `T pin <topics|sketch|all> off|on`. The viewer can also minimize or close a panel with its own buttons: leave it that way until they ask. "Show the topics again": `T topics` with no list. "Go back to topic n": redo that screen and `topic(n)`.

Answer the user's questions before moving on: check the code or the data first, and correct yourself plainly when you
were wrong. Say it when a page is outdated, confusing or not needed, and suggest keep, change or remove.

**Data.** Anything that creates or changes data: say what, ask first, use made-up names that start with the settings'
`dataPrefix` (default `Demo`), and keep a list for the end. Stop before the save button when the user only wants to
see the form.

**Secrets.** Never read a secret aloud or print it. Screenshots hide password fields, `[data-secret]` and the settings'
`mask` selectors on their own; add a selector there for any other secret the app shows.

## Sketches

When words are not enough, use the `sketch` skill: draw the idea over the page with a "SKETCH ONLY - NOT BUILT" badge
and made-up data. When the user accepts it, save it at once in the settings' `sketches` folder with a short note (what
was decided, what is made up, where the data comes from), and link it from the demo notes. Whoever builds the screen
later should get the image.

## Notes

Note feedback; do not build it unless the user asks for the change in this session. Write the notes where the settings'
`notes` says (`<id>` is what you demo), or where the project's instructions say, else ask once. Format: date, topics
shown, then one line per decision: **fix now**, **change later**, **remove**, **to decide**, with what it
affects. When a question becomes a design decision (it changes something already agreed, or affects others), say so, offer to compare options with their costs, recommend one, and record the result or
the open question.

## Finish

1. Offer to remove the demo data you listed. Put back anything you switched for a failure case.
2. `T stop` closes the browser and the panels that Demo Pilot opened (nothing else).
3. Save the notes and accepted sketches the way the project keeps such files (ask when unsure).
4. Summarise: what to fix now, the rest of the list, and what comes next.

Stopped halfway: write the topics still open into the notes, so a new session can go on from there.
