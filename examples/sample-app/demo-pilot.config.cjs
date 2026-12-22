// Settings for the bundled sample app (used by the tests and the README walkthrough).
module.exports = {
  appUrl: `http://127.0.0.1:${process.env.SAMPLE_PORT || 4599}`,
  startPath: "/",
  contentSelector: "main",
  outDir: ".runs/demo-pilot",
  notes: "demo-notes/<id>.md",
  sketches: "demo-notes/sketches/",
};
