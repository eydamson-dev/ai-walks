---
name: sketch
description: Draw an accurate, app-styled sketch (mockup) of a proposed screen or change over the real running page in the Demo Pilot browser - cream box with a dashed orange border and a SKETCH ONLY - NOT BUILT badge, the app's own menu still visible, made-up data and a short footer - and save it when accepted. Use when the user asks for a sketch, mockup or drawing of a UI idea during a demo or review.
argument-hint: "<what to draw>"
---

# Demo Pilot: sketch

Draw the proposed screen **over the real page**, so the app's menu and top bar show where it lives. Never a standalone
wireframe. Always look at the screenshot and fix wrapping or clipping before you show it.

## How

Use the `sketch` helper from the demo tool (see the `demo` skill for the script form). It measures the app's content
area from the settings' `contentSelector` (default `main`) and covers only that, with the badge top right:

```js
require("<this skill's base directory>/../../lib/browser.cjs").run(async ({ open, sketch, cap, shot }) => {
  await open("/settings");
  await sketch({
    title: "General",
    subtitle: "Your company's name, time zone and how dates are shown.",
    html: `…cards, fields and tables in the app's own style…`,
    footer: "<b>Changed from today:</b> two cards instead of one long form · …",
    note: "Real values: time zone and locale. Made up: the grey example name.",
  });
  await cap("A drawing of how it could look. Not built.");
  await shot("sketch-settings");
});
```

`left` and `top` override the measured position when an app has no clear content element.

## Make it look like the app

- Read the app's real type scale, spacing, borders and colours from the page (computed styles of a heading, a card, a
  field, a table) and copy them: cards white with a light border and 8 px radius, labels and inputs on one baseline,
  equal-width fields in a row.
- Use the app's own words. Mark made-up data as made up in `note`; name any real value you show.
- One idea per sketch. Keep it on one screen: no scrolling inside the sketch.

## Check before showing

Real menu and top bar visible; badge visible; nothing clipped or badly wrapped; fields aligned; made-up data labelled.
Then describe the differences from the current page in plain words and ask whether to accept it.

## When accepted

1. Save the screenshot in the settings' `sketches` folder as `<page>.png` (or where the project's instructions say).
2. Next to it, in the folder's `README.md`: what was decided, what is made up, where the data comes from, and the image.
3. Add one line to the demo notes linking it. Whoever builds the screen later should get the image.

Rejected or undecided sketches: save them only when the user asks, marked as such.
