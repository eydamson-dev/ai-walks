# Changelog

## Unreleased

- Installing with voice on Windows now shows why AI Talks could not be installed, instead of only that it was not.

## 0.1.0 (2026-12-22)

Published for a few hours on 2026-12-22 as *Demo Pilot*. If you installed that, remove it and install AI Walks.

- `demo` and `sketch` skills for Claude Code.
- Visible browser (Chromium through Playwright), opened maximized, driven one screen at a time.
- Numbered boxes on every part discussed, with readable labels and warnings for parts that are missing or too big.
- Topics panel and sketch panel: borderless Electron windows in the browser's bottom right corner that move off the numbered
  boxes and go back; draggable, pinnable, or on another screen. The sketch panel takes images and HTML designs.
- Each project has its own browser and panels, so two demos can run at the same time.
- Before view: the previous demo's picture of the same page, kept automatically.
- Secrets hidden in every screenshot (password fields, also after "Show password", `[data-secret]`, your own selectors).
- Runs on Linux and Windows 11 (needs Node.js 22.12 or newer, as Electron does). On a fresh Windows, setup unpacks Electron
  without the Visual C++ runtime, and lets the browser's sandbox read its folder; without that the first page never loaded.
- The installer opens the browser and the panel app once at the end, and says what to do when this computer blocks them.
- Works on an Ubuntu 24.04 desktop: the demo browser no longer waits for a locked desktop keyring (no page loaded), and on
  GNOME the panels no longer raise a "is ready" notification. If a demo on your app had you signed in, sign in once more.
- Uninstalling closes an open demo and leaves nothing of AI Walks behind: the panels' and browser's data now live in the
  runtime folder, and Claude Code's cached copy of the plugin is deleted.
- Per-project settings file with your app address and your own sign-in steps.
