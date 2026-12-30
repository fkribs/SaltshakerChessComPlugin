const fs = require("node:fs");
const read = path => fs.readFileSync(path, "utf8").replaceAll("\r\n", "\n");
// The Saltshaker VM has no require. Bundle just the rules library.
fs.mkdirSync("dist", { recursive: true });
fs.writeFileSync("dist/index.js", [
  "const rules = {}; (function(exports){",
  read("node_modules/chess.js/dist/cjs/chess.js"),
  "})(rules);",
  read("src/stats.js"),
  read("src/tracker.js"),
  read("src/index.js")
].join("\n"));
fs.copyFileSync("node_modules/chess.js/LICENSE", "dist/chess.js-LICENSE.txt");
