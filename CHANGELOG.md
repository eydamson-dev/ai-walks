# Changelog

## 0.1.0 (unreleased)

Published for a few hours on 2026-12-22 as *Demo Pilot*. If you installed that, remove it and install AI Walks.

- `demo` and `sketch` skills for Claude Code.
- Visible browser (Chromium through Playwright), opened maximized, driven one screen at a time.
- Numbered boxes on every part discussed, with readable labels and warnings for parts that are missing or too big.
- Topics panel and sketch panel: borderless Electron windows in the browser's bottom right corner that move off the numbered
  boxes and go back; draggable, pinnable, or on another screen. The sketch panel takes images and HTML designs.
- Each project has its own browser and panels, so two demos can run at the same time.
- Before view: the previous demo's picture of the same page, kept automatically.
- Secrets hidden in every screenshot (password fields, also after "Show password", `[data-secret]`, your own selectors).
- Per-project settings file with your app address and your own sign-in steps.
