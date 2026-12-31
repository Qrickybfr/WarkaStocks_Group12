// Rewrites docs/licences.md from the two lockfiles: node scripts/list-licences.mjs
import { readFileSync, writeFileSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const lines = [
  "# Licences of the libraries used",
  "",
  "Made by `node scripts/list-licences.mjs`. Run it again after changing a dependency.",
];
for (const app of ["backend", "frontend"]) {
  const { packages } = read(`${app}/package-lock.json`);
  const root = packages[""];
  const direct = Object.keys({ ...root.dependencies, ...root.devDependencies }).sort();
  const counts = new Map();
  for (const [path, info] of Object.entries(packages)) {
    if (path) counts.set(info.license ?? "not stated", (counts.get(info.license ?? "not stated") ?? 0) + 1);
  }
  lines.push("", `## ${app[0].toUpperCase()}${app.slice(1)}`, "", "| Library | Version | Licence |", "| --- | --- | --- |");
  for (const name of direct) {
    const info = packages[`node_modules/${name}`];
    lines.push(`| ${name} | ${info.version} | ${info.license ?? "not stated"} |`);
  }
  lines.push("", "All packages, including indirect ones:", "");
  for (const [licence, count] of [...counts].sort((a, b) => b[1] - a[1])) lines.push(`- ${licence}: ${count}`);
}
writeFileSync(new URL("../docs/licences.md", import.meta.url), `${lines.join("\n")}\n`);
