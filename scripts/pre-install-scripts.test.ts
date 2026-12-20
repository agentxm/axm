/**
 * A workflow step that lowers `verifyDepsBeforeRun` runs its package script
 * before `pnpm install`, so nothing that script loads may come from
 * `node_modules`. The lowered check is the declaration; this derives the
 * entry points from it and fails locally on an import that would only fail
 * in that job.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import ts from "typescript";
import { describe, expect, it } from "vitest";

const repoRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const workflowsRoot = path.join(repoRoot, ".github", "workflows");

const PRE_INSTALL_RUN = /--config\.verify-deps-before-run=warn\s+run\s+([\w:.-]+)/gu;
const SOURCE_COMMAND = /^bun (scripts\/[\w./-]+\.ts)$/u;

const preInstallPackageScripts = (): readonly string[] => [
  ...new Set(
    fs
      .readdirSync(workflowsRoot)
      .filter((file) => file.endsWith(".yml"))
      .flatMap((file) =>
        [...fs.readFileSync(path.join(workflowsRoot, file), "utf8").matchAll(PRE_INSTALL_RUN)].map(
          (match) => match[1] ?? "",
        ),
      ),
  ),
];

const packageScript = (name: string): unknown => {
  const manifest: unknown = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"),
  );
  if (typeof manifest !== "object" || manifest === null || !("scripts" in manifest))
    return undefined;
  const scripts = manifest.scripts;
  return typeof scripts === "object" && scripts !== null
    ? Object.entries(scripts).find(([key]) => key === name)?.[1]
    : undefined;
};

/** Every non-builtin, non-relative specifier the entry point can load, with its importer. */
const dependencySpecifiers = (entry: string): readonly string[] => {
  const found: string[] = [];
  const visited = new Set<string>();
  const pending = [path.join(repoRoot, entry)];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (visited.has(file)) continue;
    visited.add(file);
    for (const { fileName } of ts.preProcessFile(fs.readFileSync(file, "utf8")).importedFiles) {
      if (fileName.startsWith("node:")) continue;
      if (fileName.startsWith(".")) {
        pending.push(path.resolve(path.dirname(file), fileName.replace(/\.js$/u, ".ts")));
        continue;
      }
      found.push(`${path.relative(repoRoot, file)} imports ${fileName}`);
    }
  }
  return found.sort();
};

describe("package scripts run before workspace dependencies exist", () => {
  const scripts = preInstallPackageScripts();

  it("are declared by the workflow steps that lower the dependency check", () => {
    expect(scripts.length).toBeGreaterThan(0);
  });

  it.each(scripts)("%s loads only Node built-ins and relative modules", (name) => {
    const command = packageScript(name);
    const entry = typeof command === "string" ? SOURCE_COMMAND.exec(command)?.[1] : undefined;
    if (entry === undefined)
      throw new Error(`${name} must run one source file as \`bun scripts/<file>.ts\`.`);
    expect(dependencySpecifiers(entry)).toEqual([]);
  });
});
