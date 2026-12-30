// Copies the site's static files into docs/. tsc writes docs/js/; tools/extract writes docs/data/ and docs/img/.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const at = (path: string) => new URL(path, root);

const GENERATED = ["docs/js", "docs/css", "docs/index.html", "docs/cost.html", "docs/build.html", "docs/.nojekyll", "docs/img/icon/monster.png"];

// scripts/version.ts renames docs/js and docs/css to versioned folders, so earlier builds leave js-<hash> and css-<hash>.
const VERSIONED = readdirSync(at("docs/")).filter((name) => /^(js|css)-[0-9a-f]+$/.test(name)).map((name) => `docs/${name}`);

[...GENERATED, ...VERSIONED].forEach((path) => rmSync(at(path), { recursive: true, force: true }));
mkdirSync(at("docs/css"), { recursive: true });

const COPIES: ReadonlyArray<readonly [string, string]> = [
  ["src/pages/index.html", "docs/index.html"],
  ["src/pages/cost.html", "docs/cost.html"],
  ["src/pages/build.html", "docs/build.html"],
  ["src/css/site.css", "docs/css/site.css"],
  ["design-system/tokens.css", "docs/css/tokens.css"],
  ["design-system/fonts", "docs/css/fonts"],
  ["design-system/assets/icon/monster.png", "docs/img/icon/monster.png"],
];

COPIES.forEach(([from, to]) => cpSync(at(from), at(to), { recursive: true }));
writeFileSync(at("docs/.nojekyll"), "");
console.log(`Copied ${COPIES.length} paths into docs/`);
