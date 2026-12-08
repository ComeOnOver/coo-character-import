// Checks module.json before a release: every file it names exists, the version matches package.json and the tag,
// and the download link points at that version. Run by CI on every PR and by the release workflow.
import { existsSync, readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync("module.json", "utf8"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const problems = [];
const tag = process.env.RELEASE_TAG;

for (const file of [...manifest.esmodules, ...manifest.styles, ...manifest.languages.map((l) => l.path), "LICENSE", "README.md", "CHANGELOG.md"]) {
  if (!existsSync(file)) problems.push(`module.json names ${file}, which does not exist`);
}
if (manifest.version !== pkg.version) problems.push(`module.json ${manifest.version} != package.json ${pkg.version}`);
if (!manifest.download.includes(`/v${manifest.version}/`)) problems.push(`download is not for v${manifest.version}`);
if (tag && tag !== `v${manifest.version}`) problems.push(`tag ${tag} != v${manifest.version}`);
if (!manifest.relationships.systems.some((s) => s.id === "pf2e") || !manifest.relationships.systems.some((s) => s.id === "sf2e")) {
  problems.push("module.json must list both pf2e and sf2e");
}
for (const p of problems) console.error(`✖ ${p}`);
if (problems.length) process.exit(1);
console.log(`module.json OK (v${manifest.version})`);
