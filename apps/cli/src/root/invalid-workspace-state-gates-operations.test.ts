/**
 * The per-family operation sweep for `cli/invalid-workspace-state-gates-operations`.
 *
 * The companion test lives in
 * `packages/core/workspace-kernel/src/reconciliation/invalid-workspace-state-gates-operations.test.ts`,
 * beside the readers that refuse to construct the workspace records. The rule
 * it states is about every operation that reads or changes workspace state,
 * and only the CLI composition root can reach all five families at once, so
 * the operation-level evidence that no family bypasses the gate, and that no
 * writer touches the faulty file, runs here.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { LOCKFILE_VERSION } from "@agentxm/workspace-kernel/workspace-state";
import { renderSuggestedAction } from "@agentxm/workspace-kernel/operations";
import { getAppError } from "../test-support/test-helpers.js";
import { handleUpdate } from "./update/handler.js";
import { handleInstall } from "./install/handler.js";
import { handleLint } from "./lint/handler.js";
import { handleList } from "./list/command.js";
import { handleSync } from "./sync/handler.js";

import { makeSpecWorkspace, writeLocalSkillPackage } from "../test-support/install-harness.js";
import { snapshotTree } from "@agentxm/test-support";

type WorkspaceScope = "project" | "user";
type SpecWorkspace = ReturnType<typeof makeSpecWorkspace>;
type GateError = ReturnType<typeof getAppError>;

const userSettingsPath = (workspace: SpecWorkspace): string =>
  path.join(workspace.userHome, ".axm", "workspace", "axm.json");

const projectSettingsPath = (workspace: SpecWorkspace): string =>
  path.join(workspace.root, "axm.json");

const lockPathFor = (workspace: SpecWorkspace, scope: WorkspaceScope): string =>
  scope === "project"
    ? path.join(workspace.root, "axm.lock")
    : path.join(workspace.userHome, ".axm", "workspace", "axm.lock");

const initializeUserSettings = (workspace: SpecWorkspace): void => {
  fs.mkdirSync(path.dirname(userSettingsPath(workspace)), { recursive: true });
  fs.writeFileSync(userSettingsPath(workspace), `${JSON.stringify({ agents: ["claude-code"] })}\n`);
};

const replaceFile = (target: string, write: (target: string) => void): string => {
  fs.rmSync(target, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(target), { recursive: true });
  write(target);
  return target;
};

const suggestedCommands = (error: GateError): ReadonlyArray<string> | undefined =>
  error.suggestions
    ?.map(renderSuggestedAction)
    .flatMap((suggestion) => (suggestion.cmd === undefined ? [] : [suggestion.cmd]));

/**
 * One row per invalid workspace state: how the fault is arranged and, for a
 * newer lockfile, the structured problem and the only non-destructive route.
 */
interface FaultRow {
  readonly fault: string;
  /** Workspace scope the gated operation runs in. */
  readonly scope: WorkspaceScope;
  /** Writes the fault and returns the path of the faulty file. */
  readonly arrange: (workspace: SpecWorkspace) => string;
  readonly expectDiagnosis?: (error: GateError, faultPath: string) => void;
}

const newerLockfileRow = (scope: WorkspaceScope): FaultRow => {
  const observedVersion = LOCKFILE_VERSION + 1;
  return {
    fault: `a newer ${scope} lockfile version`,
    scope,
    arrange: (workspace) => {
      if (scope === "user") initializeUserSettings(workspace);
      return replaceFile(lockPathFor(workspace, scope), (target) =>
        fs.writeFileSync(target, `version = ${observedVersion}\n`),
      );
    },
    expectDiagnosis: (error, lockPath) => {
      expect(error.problem).toEqual({
        code: "workspace-lockfile-version-unsupported",
        path: lockPath,
        observedVersion,
        supportedVersion: LOCKFILE_VERSION,
        direction: "newer",
      });
      expect(suggestedCommands(error)).toEqual(["axm upgrade"]);
    },
  };
};

const malformedProjectSettings: FaultRow = {
  fault: "project settings with malformed JSON",
  scope: "project",
  arrange: (workspace) =>
    replaceFile(projectSettingsPath(workspace), (target) => fs.writeFileSync(target, "{ not-json")),
};

/**
 * The reader-level refusal of every fault kind is the specification's
 * evidence. Here, each writing family meets each file it could overwrite with
 * a broken or newer copy; read-only families meet one fault.
 */
const writerFaultRows: ReadonlyArray<FaultRow> = [
  malformedProjectSettings,
  newerLockfileRow("project"),
  newerLockfileRow("user"),
  {
    fault: "a project lockfile that is not valid TOML",
    scope: "project",
    arrange: (workspace) =>
      replaceFile(lockPathFor(workspace, "project"), (target) =>
        fs.writeFileSync(target, "version = [\n"),
      ),
  },
];

type OperationFamily = "read" | "diagnose" | "preview" | "mutate" | "force-mutate";

const invokeOperation = (
  workspace: SpecWorkspace,
  scope: WorkspaceScope,
  family: OperationFamily,
  packagePath: string,
): Effect.Effect<unknown, unknown> => {
  switch (family) {
    case "read":
      return workspace
        .provide(handleList({ types: [], outdated: false, deprecated: false, archived: false }))
        .pipe(
          Effect.flip,
          Effect.map((error): unknown => error),
        );
    case "diagnose":
      return workspace
        .provide(
          handleLint({
            mode: "query",
            selection: {
              workspaceRoot: workspace.root,
              userHome: workspace.userHome,
              scope,
              input: { view: "filesystem" },
              nativeView: { kind: "workspace" },
              fix: false,
            },
            strict: false,
          }),
        )
        .pipe(
          Effect.flip,
          Effect.map((error): unknown => error),
        );
    case "preview":
      return workspace.provide(handleSync({ preview: true })).pipe(
        Effect.flip,
        Effect.map((error): unknown => error),
      );
    case "mutate":
      return workspace
        .provide(
          handleInstall({
            type: Option.none(),
            source: Option.some(packagePath),
            selectors: {},
            all: true,
            preview: false,
            bind: [],
            bindEnv: [],
            localName: Option.none(),
            bundled: false,
          }),
        )
        .pipe(
          Effect.flip,
          Effect.map((error): unknown => error),
        );
    case "force-mutate":
      return workspace
        .provide(handleUpdate({ source: Option.none(), reinstall: true, preview: false }))
        .pipe(
          Effect.flip,
          Effect.map((error): unknown => error),
        );
  }
};

const writingFamilies: ReadonlyArray<OperationFamily> = ["mutate", "force-mutate"];
const readOnlyFamilies: ReadonlyArray<OperationFamily> = ["read", "diagnose", "preview"];

const decisionTable = [
  ...writerFaultRows.flatMap((row) =>
    writingFamilies.map((family) => ({ fault: row.fault, family, row })),
  ),
  ...readOnlyFamilies.map((family) => ({
    fault: malformedProjectSettings.fault,
    family,
    row: malformedProjectSettings,
  })),
];

const workspaceStates = (workspace: SpecWorkspace) => ({
  project: snapshotTree(workspace.root),
  user: snapshotTree(workspace.userHome),
});

describe("Invalid workspace state gates operations", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.effect.each(decisionTable)(
    "$fault ends the $family operation before it begins",
    ({ family, row }) =>
      Effect.gen(function* () {
        const workspace = makeSpecWorkspace({
          machine: true,
          flags: { json: true },
          scope: row.scope,
        });
        cleanups.push(workspace.cleanup);
        const packagePath = writeLocalSkillPackage(workspace.root, { name: "gated" });
        const faultPath = row.arrange(workspace);
        const before = workspaceStates(workspace);

        const failure = yield* invokeOperation(workspace, row.scope, family, packagePath);

        const error = getAppError(failure);
        expect(error.code).toBe("validation");
        expect(error.detail).toContain(faultPath);
        row.expectDiagnosis?.(error, faultPath);
        expect(workspace.rendererState.results).toEqual([]);
        expect(workspaceStates(workspace)).toEqual(before);
      }),
  );
});
