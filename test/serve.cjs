// A tiny static server for the sample app: node test/serve.cjs [port]
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const port = Number(process.argv[2] || process.env.SAMPLE_PORT || 4599);
const dir = path.join(__dirname, "..", "examples", "sample-app");
http
  .createServer((req, res) => {
    const file = path.join(dir, req.url === "/" ? "index.html" : path.normalize(req.url).replace(/^([/\\])+/, ""));
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": file.endsWith(".html") ? "text/html" : "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, "127.0.0.1", () => console.log(`sample app on http://127.0.0.1:${port}`));
