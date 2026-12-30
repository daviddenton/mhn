// Moves docs/js and docs/css into folders named by a hash of their files, and points the pages at them.
// The host lets browsers cache JS and CSS for hours, so a new build needs new URLs, or a page can load old and new modules together.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";

const docs = new URL("../docs/", import.meta.url);
const at = (path: string) => new URL(path, docs);

const FOLDERS = ["js", "css"] as const;
const PAGES = ["index.html", "build.html", "cost.html"] as const;

const files = (folder: string): ReadonlyArray<string> =>
  readdirSync(at(`${folder}/`), { recursive: true })
    .map((name) => `${folder}/${name}`)
    .filter((path) => statSync(at(path)).isFile())
    .toSorted();

const hash = FOLDERS.flatMap(files)
  .reduce((digest, path) => digest.update(path).update(readFileSync(at(path))), createHash("sha256"))
  .digest("hex")
  .slice(0, 10);

FOLDERS.forEach((folder) => renameSync(at(folder), at(`${folder}-${hash}`)));

PAGES.forEach((page) => {
  const html = readFileSync(at(page), "utf8").replaceAll('href="css/', `href="css-${hash}/`).replaceAll('src="js/', `src="js-${hash}/`);
  writeFileSync(at(page), html);
});

console.log(`Versioned js and css as ${hash}`);
