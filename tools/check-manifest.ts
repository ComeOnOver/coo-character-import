// Checks module.json before a release: every file it names exists (run after `bun run build`), the version matches
// package.json and the tag, and the download link points at that version. Run by CI on every PR and on release.
import { existsSync, readFileSync } from "node:fs";

interface Manifest {
  version: string;
  download: string;
  esmodules: string[];
  styles: string[];
  languages: { path: string }[];
  relationships: { systems: { id: string }[] };
}

const manifest = JSON.parse(readFileSync("module.json", "utf8")) as Manifest;
const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { version: string };
const problems: string[] = [];
const tag = process.env.RELEASE_TAG;

for (const file of [...manifest.esmodules, ...manifest.styles, ...manifest.languages.map((l) => l.path), "LICENSE", "README.md", "CHANGELOG.md"]) {
  if (!existsSync(file)) problems.push(`module.json names ${file}, which does not exist (run bun run build first)`);
}
if (manifest.version !== pkg.version) problems.push(`module.json ${manifest.version} != package.json ${pkg.version}`);
if (!manifest.download.includes(`/v${manifest.version}/`)) problems.push(`download is not for v${manifest.version}`);
if (tag && tag !== `v${manifest.version}`) problems.push(`tag ${tag} != v${manifest.version}`);
for (const system of ["pf2e", "sf2e"]) {
  if (!manifest.relationships.systems.some((s) => s.id === system)) problems.push(`module.json must list the ${system} system`);
}
for (const p of problems) console.error(`✖ ${p}`);
if (problems.length) process.exit(1);
console.log(`module.json OK (v${manifest.version})`);
