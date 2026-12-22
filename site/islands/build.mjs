// npm run build: writes site/assets/fx.js, islands.js, islands.css and vendor-licenses.txt.
// The outputs are committed, so the site build (site/build.py) and CI need no Node packages.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import * as esbuild from "esbuild";

const out = path.resolve("../assets");
const common = { bundle: true, minify: true, format: "iife", target: "es2020", legalComments: "none", metafile: true, logLevel: "warning" };
const fx = await esbuild.build({ ...common, entryPoints: ["src/fx.js"], outfile: path.join(out, "fx.js") });
const islands = await esbuild.build({
  ...common,
  entryPoints: ["src/islands.tsx"],
  outfile: path.join(out, "islands.js"),
  jsx: "automatic",
  alias: { "@/lib/utils": "./src/lib/utils.ts" },
  define: { "process.env.NODE_ENV": '"production"' },
});
execFileSync(path.resolve("node_modules/.bin/tailwindcss"), ["-i", "src/islands.css", "-o", path.join(out, "islands.css"), "--minify"], { stdio: "inherit" });

// One licence file for everything bundled: npm packages from the metafiles, plus the two vendored sources.
const pkgs = new Set();
for (const r of [fx, islands]) {
  for (const f of Object.keys(r.metafile.inputs)) {
    const m = f.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//);
    if (m) pkgs.add(m[1]);
  }
}
const parts = [
  "Third-party code bundled into fx.js, islands.js and islands.css. All MIT licensed.",
  "Bklit UI ring chart (github.com/bklit/bklit-ui) and Kokonut UI metric card (github.com/kokonut-labs/kokonutui) are vendored in site/islands/src/vendor; see VENDOR.md there.",
];
const licence = (dir) => fs.readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
for (const [name, dir] of [["Bklit UI", "src/vendor/bklit"], ["Kokonut UI", "src/vendor/kokonut"], ...[...pkgs, "tailwindcss"].sort().map((p) => [p, `node_modules/${p}`])]) {
  const f = licence(dir);
  const version = fs.existsSync(`${dir}/package.json`) ? "@" + JSON.parse(fs.readFileSync(`${dir}/package.json`, "utf8")).version : "";
  parts.push(`==== ${name}${version} ====\n` + (f ? fs.readFileSync(path.join(dir, f), "utf8").trim() : "(licence file not found)"));
}
fs.writeFileSync(path.join(out, "vendor-licenses.txt"), parts.join("\n\n") + "\n");
for (const f of ["fx.js", "islands.js", "islands.css", "vendor-licenses.txt"]) console.log(f, fs.statSync(path.join(out, f)).size, "bytes");
console.log("bundled packages:", [...pkgs].sort().join(", "));
