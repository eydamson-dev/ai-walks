// Opens a hidden window and quits: shows that Electron works on this computer (see ../check.cjs).
"use strict";
const { app, BrowserWindow } = require("electron");
if (process.env.AI_WALKS_PANELS_DATA) app.setPath("userData", process.env.AI_WALKS_PANELS_DATA);
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL("data:text/html,<title>ok</title>");
  console.log("ai-walks-ok");
  app.exit(0);
});
