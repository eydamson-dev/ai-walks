// All a panel page may ask of the app: its own pin, minimize, restore and close, and the sketch's large size.
"use strict";
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("pilot", {
  togglePin: () => ipcRenderer.invoke("toggle-pin"),
  minimize: () => ipcRenderer.invoke("mini", true),
  restore: () => ipcRenderer.invoke("mini", false),
  close: () => ipcRenderer.invoke("close"),
  toggleSize: () => ipcRenderer.invoke("toggle-size"),
});
