/**
 * Transport checks for `axm packs add`.
 *
 * Member selection, recorded ranges, and use-case preview purity are accepted
 * in `packages/core/workspace-features/src/authoring/pack-membership/*.spec.ts`.
 * These cases cover what only the command shell decides: that `--preview`
 * reaches the use case, and that an installed but unmanaged extension is
 * refused rather than recorded as a dependency consumers cannot resolve.
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { afterEach, beforeEach } from "vitest";
import {
  computeMaterializedTreeIntegritySync,
  exactVersion,
  extensionName,
  handle,
  makeLocalSkillLockEntry,
  makeRegistrySkillLockEntry,
  writeWorkspaceFiles,
} from "../../test-support/test-stubs.js";
import { getAppError, makeWorkspaceHandlerTestContext } from "../../test-support/test-helpers.js";
import { handlePacksAdd } from "./add.js";

import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { ledgerRows } from "../../test-support/test-screen.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A workspace owning one authored pack and the given installed skills. */
const initWorkspace = (
  root: string,
  pack: string,
  skills: Record<string, string>,
  lockfileSkills: Record<string, unknown>,
) => {
  const axmDir = path.join(root, ".axm");
  const packageDir = (name: string) =>
    path.join(
      root,
      "agent_extensions",
      "_local",
      "absolute",
      "root",
      "tmp",
      "test-registry",
      "@acme",
      "skills",
      name,
    );
  /** The canonical package name and version a lock entry accepts. */
  const accepted = (name: string, raw: Record<string, unknown>) => {
    const identity = isRecord(raw["identity"]) ? raw["identity"] : {};
    const resolved = isRecord(raw["resolved"]) ? raw["resolved"] : {};
    return {
      packageName: typeof identity["name"] === "string" ? identity["name"] : name,
      version: typeof resolved["version"] === "string" ? resolved["version"] : "1.0.0",
    };
  };
  for (const [name, raw] of Object.entries(lockfileSkills)) {
    if (!isRecord(raw)) continue;
    const { packageName, version } = accepted(name, raw);
    const dir = packageDir(packageName);
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "skill.json"),
      JSON.stringify({ owner: "@acme", type: "skill", name: packageName, version }),
    );
    fs.writeFileSync(
      path.join(dir, "src", "SKILL.md"),
      `---\nname: ${packageName}\ndescription: Test skill\n---\n`,
    );
  }
  const lockedSkills = Object.fromEntries(
    Object.entries(lockfileSkills).map(([name, raw]) => {
      if (!isRecord(raw)) return [name, raw];
      const treeIntegrity = computeMaterializedTreeIntegritySync(
        packageDir(accepted(name, raw).packageName),
      );
      const pathSource = isRecord(raw["source"]) && raw["source"]["type"] === "path";
      return [
        name,
        { ...raw, ...(pathSource ? { resolved: { tree: treeIntegrity } } : {}), treeIntegrity },
      ];
    }),
  );
  writeWorkspaceFiles(axmDir, {
    owner: "@acme",
    packs: { [pack]: "workspace" },
    skills,
    sources: [{ type: "registry", name: "test", location: "file:///tmp/test-registry" }],
    lockfileSkills: lockedSkills,
  });
  const packDir = path.join(root, "packs", pack);
  fs.mkdirSync(packDir, { recursive: true });
  fs.writeFileSync(
    path.join(packDir, "pack.json"),
    JSON.stringify(
      { owner: "@acme", type: "pack", name: pack, version: "0.0.1", dependencies: {} },
      null,
      2,
    ),
  );
  return path.join(packDir, "pack.json");
};

describe("packs-add.handler", () => {
  let tempDir: string;
  let originalCwd: string;

  beforeEach(() => {
    originalCwd = process.cwd();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "packs-add-handler-test-"));
    process.chdir(tempDir);
  });

  afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it.effect("performs no writes when preview mode is active", () => {
    const { provide, rendererState } = makeWorkspaceHandlerTestContext();
    const manifestPath = initWorkspace(
      tempDir,
      "frontend-tools",
      { "code-review": "@acme/skills/code-review" },
      {
        "code-review": makeRegistrySkillLockEntry({
          owner: handle("@acme"),
          name: extensionName("code-review"),
          resolvedVersion: exactVersion("1.2.0"),
          endpoint: decodeRegistryEndpointSync("file:///tmp/test-registry"),
          publisherBindingId: "hbnd_test",
        }),
      },
    );
    const manifestBefore = fs.readFileSync(manifestPath, "utf-8");

    return provide(
      Effect.gen(function* () {
        yield* handlePacksAdd({
          pack: "frontend-tools",
          extension: "code-review",
          preview: true,
        });

        expect(fs.readFileSync(manifestPath, "utf-8")).toBe(manifestBefore);
        expect(ledgerRows(rendererState).join("\n")).toContain(">=1.2.0");
      }),
    );
  });

  it.effect("fails when extension is not registry-sourced", () => {
    const { provide } = makeWorkspaceHandlerTestContext();
    const manifestPath = initWorkspace(
      tempDir,
      "my-pack",
      { "local-skill": "./some/path" },
      { "local-skill": makeLocalSkillLockEntry({ path: "some/path" }) },
    );
    const manifestBefore = fs.readFileSync(manifestPath, "utf-8");

    return provide(
      Effect.gen(function* () {
        const error = yield* handlePacksAdd({
          pack: "my-pack",
          extension: "local-skill",
          preview: false,
        }).pipe(Effect.flip);
        expect(getAppError(error).detail).toContain("not a managed");
        expect(fs.readFileSync(manifestPath, "utf-8")).toBe(manifestBefore);
      }),
    );
  });
});
