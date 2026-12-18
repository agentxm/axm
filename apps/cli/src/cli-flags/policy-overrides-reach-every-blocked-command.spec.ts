import * as fs from "node:fs";
import * as path from "node:path";

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { collectHelpFiles } from "../test-support/command-tree-test-helpers.js";
import { handleAgentsAdd } from "../root/agents/add.js";
import { handleInstall } from "../root/install/handler.js";
import { handleSync } from "../root/sync/handler.js";
import { handleUpdate } from "../root/update/handler.js";
import { handleWorkspaceUpdate } from "../root/update/workspace-update-handler.js";

import { defineSpecification } from "@agentxm/specification-metadata";
import { makeSpecWorkspace } from "../test-support/install-harness.js";
import { probeFlag } from "../test-support/parser-probe.js";
import { makeFileRegistry } from "@agentxm/registry-client/testing";

export const specification = defineSpecification({
  requirement: "cli/policy-overrides-reach-every-blocked-command",
  title: "The one-shot release-age override reaches every command the gate can block",
  statement:
    "Every command whose outcome the minimum release age can change shall accept --ignore-release-age; that flag shall carry the same one-shot meaning on every command that accepts it and a newly accepted release shall identify the one-shot exemption in the operation result; and no other flag shall grant that bypass.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics"],
  boundaryRationale:
    "Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.",
  boundary: "platform",
  methods: ["contract", "decision-table", "static"],
  derivedFrom: ["cli/force-bypasses-only-named-policies"],
  supersedes: [],
  assumptions: [],
  openQuestions: [
    "Whether enabling an already-installed extension should resolve from source at all, or should read only the accepted resolution and never reach the gate. Activation accepts the override today because the gate can block it today; deciding that question may remove activation from the gated inventory instead.",
  ],
  limitations: [
    {
      limitation:
        "The decision table exercises root and typed install and update, sync and agent addition. Commands routing into the same handler share its behavior by construction, and the registration and parser checks below do cover every path.",
      retirementCondition:
        "The specification harness exports a driver for every gate-blockable command path, letting the decision table run per path.",
    },
  ],
});

const OVERRIDE = "--ignore-release-age";
const SHARED_DESCRIPTION =
  "Take a release younger than the configured minimum release age, for this run only";

const SKILL = "reviewer";
const FQN = `@acme/skills/${SKILL}`;

/**
 * Every `withReleaseAgePosture` call site in the CLI, as `[file, argument]`.
 *
 * The posture is a declared input, so a command that consults the gate cannot
 * compile without discharging it here. Reading the argument at each site is
 * what keeps a command from discharging it with a hard-coded decision instead
 * of the flag the operator can see.
 */
const postureCallSites = (): ReadonlyArray<readonly [string, string]> => {
  const commandRoot = path.resolve(import.meta.dirname, "..");
  const sites: Array<readonly [string, string]> = [];
  const walk = (directory: string): void => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(entryPath);
        continue;
      }
      if (!entry.name.endsWith(".ts") || entry.name.includes(".test.")) continue;
      const source = fs.readFileSync(entryPath, "utf8");
      for (const match of source.matchAll(/withReleaseAgePosture\(([^)]*)\)/gu)) {
        sites.push([path.relative(commandRoot, entryPath), (match[1] ?? "").trim()]);
      }
    }
  };
  walk(commandRoot);
  return sites;
};

type SpecWorkspace = ReturnType<typeof makeSpecWorkspace>;

/** The version the gate withholds, and the version it would leave in place. */
interface HeldFixture {
  readonly workspace: SpecWorkspace;
  /** The version the gate holds; taking the override selects exactly this. */
  readonly heldVersion: string;
  /** The version the workspace keeps while the hold stands, if any. */
  readonly keptVersion?: string;
}

const makeUnagedWorkspace = (
  cleanups: Array<() => void>,
  posture: "enforce" | "ignore" | undefined,
  versions: ReadonlyArray<{ readonly version: string; readonly unaged?: boolean }>,
) => {
  const registry = makeFileRegistry();
  cleanups.push(registry.cleanup);
  registry.writeSkill(
    SKILL,
    versions.map(({ version, unaged }) => ({
      version,
      body: `Guidance ${version}.`,
      ...(unaged === true ? { published: new Date().toISOString() } : {}),
    })),
  );
  const workspace = makeSpecWorkspace({
    machine: true,
    flags: { json: true },
    ...(posture === undefined ? {} : { releaseAgePosture: posture }),
    settings: { sources: [registry.source], skills: { [SKILL]: FQN } },
  });
  cleanups.push(workspace.cleanup);
  return { registry, workspace };
};

/**
 * An accepted, aged 1.0.0 with an unaged 2.0.0 behind it: the resolution
 * forms below can reach 2.0.0, and the gate is the only thing in the way.
 */
const heldNewerRelease = (
  cleanups: Array<() => void>,
  posture?: "enforce" | "ignore",
): Effect.Effect<HeldFixture> =>
  Effect.gen(function* () {
    const { registry, workspace } = makeUnagedWorkspace(cleanups, posture, [{ version: "1.0.0" }]);
    yield* handleInstall({
      type: Option.none(),
      source: Option.some(FQN),
      selectors: {},
      all: false,
      preview: false,
      bind: [],
      bindEnv: [],
      localName: Option.none(),
      bundled: false,
    }).pipe(Effect.provide(workspace.layer), Effect.orDie);
    expect(workspace.readLockfileText()).toContain('version = "1.0.0"');
    registry.writeSkill(SKILL, [
      { version: "1.0.0", body: "Guidance 1.0.0." },
      { version: "2.0.0", body: "Guidance 2.0.0.", published: new Date().toISOString() },
    ]);
    workspace.rendererState.results.splice(0);
    return { workspace, heldVersion: "2.0.0", keptVersion: "1.0.0" };
  });

/**
 * A configured skill whose only release is unaged and which nothing has
 * accepted yet — the shape materialization meets, where the gate decides
 * whether the entry can be realized at all.
 */
const heldOnlyRelease = (
  cleanups: Array<() => void>,
  posture?: "enforce" | "ignore",
): Effect.Effect<HeldFixture> =>
  Effect.sync(() => {
    const { workspace } = makeUnagedWorkspace(cleanups, posture, [
      { version: "1.0.0", unaged: true },
    ]);
    return { workspace, heldVersion: "1.0.0" };
  });

/**
 * One driver per handler the override reaches. Every registered command the
 * gate can block routes into one of these. None of them offers advance
 * approval, so a hold that survives is a hold no confirmation could lift.
 */
const blockedForms: ReadonlyArray<{
  readonly form: string;
  readonly fixture: (
    cleanups: Array<() => void>,
    posture?: "enforce" | "ignore",
  ) => Effect.Effect<HeldFixture>;
  readonly run: (workspace: SpecWorkspace) => Effect.Effect<void, unknown>;
}> = [
  {
    form: "root install",
    fixture: heldOnlyRelease,
    run: (workspace) =>
      handleInstall({
        type: Option.none(),
        source: Option.some(FQN),
        selectors: {},
        all: false,
        preview: false,
        bind: [],
        bindEnv: [],
        localName: Option.none(),
        bundled: false,
      }).pipe(Effect.provide(workspace.layer)),
  },
  {
    form: "root update",
    fixture: heldNewerRelease,
    run: (workspace) =>
      handleUpdate({ source: Option.none(), reinstall: false, preview: false }).pipe(
        Effect.provide(workspace.layer),
      ),
  },
  {
    form: "sync",
    fixture: heldOnlyRelease,
    run: (workspace) => handleSync({ preview: false }).pipe(Effect.provide(workspace.layer)),
  },
  {
    form: "agents add",
    fixture: heldOnlyRelease,
    run: (workspace) =>
      handleAgentsAdd({ ids: ["opencode"], detected: false, force: false, preview: false }).pipe(
        Effect.provide(workspace.layer),
      ),
  },
  {
    form: "the shared workspace install",
    fixture: heldOnlyRelease,
    run: (workspace) =>
      handleInstall({
        type: Option.some("skill"),
        source: Option.some(FQN),
        selectors: { skill: [] },
        all: false,
        preview: false,
        bind: [],
        bindEnv: [],
        localName: Option.none(),
        bundled: false,
      }).pipe(Effect.provide(workspace.layer)),
  },
  {
    form: "the shared workspace update",
    fixture: heldNewerRelease,
    run: (workspace) =>
      handleWorkspaceUpdate({
        selector: { resourceType: "skill", source: Option.none(), nameFilters: [] },
        planName: "Update skills",
        planDescription: Option.some("Update configured skills"),
        flags: { preview: false },
      }).pipe(Effect.provide(workspace.layer)),
  },
];

describe("The one-shot release-age override", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  it.effect("carries one definition everywhere it is registered", () =>
    Effect.gen(function* () {
      const helpFiles = yield* collectHelpFiles();
      const registered: string[] = [];
      const divergent: string[] = [];
      for (const [commandPath, doc] of helpFiles) {
        const flag = doc.flags.find((candidate) => `--${candidate.name}` === OVERRIDE);
        if (flag === undefined) continue;
        registered.push(commandPath);
        if (Option.getOrElse(flag.description, () => "") !== SHARED_DESCRIPTION) {
          divergent.push(commandPath);
        }
      }
      expect(divergent).toEqual([]);
      // The gate reaches installs, updates, activation, materialization, and
      // demotion; a surface this size is only coherent from one definition.
      expect(registered.length).toBeGreaterThan(15);
    }),
  );

  it.effect("is the one flag that grants the bypass", () =>
    Effect.gen(function* () {
      const helpFiles = yield* collectHelpFiles();
      const impostors: string[] = [];
      for (const [commandPath, doc] of helpFiles) {
        for (const flag of doc.flags) {
          const rendered = `--${flag.name}`;
          if (rendered === OVERRIDE) continue;
          if (Option.getOrElse(flag.description, () => "").includes("minimum release age")) {
            impostors.push(`${commandPath}: ${rendered}`);
          }
        }
      }
      expect(impostors).toEqual([]);
    }),
  );

  it("takes its posture from a parsed flag at every command boundary", () => {
    const sites = postureCallSites();
    expect(sites.length).toBeGreaterThan(0);
    const hardCoded = sites.filter(([, argument]) => !argument.endsWith("ignoreReleaseAge"));
    expect(hardCoded).toEqual([]);
  });

  it.effect("is accepted by the parser on every command that registers it", () =>
    Effect.gen(function* () {
      const helpFiles = yield* collectHelpFiles();
      const unrecognized: string[] = [];
      for (const [commandPath, doc] of helpFiles) {
        if (!doc.flags.some((flag) => `--${flag.name}` === OVERRIDE)) continue;
        const args = commandPath
          .replace(/^axm ?/u, "")
          .split(" ")
          .filter(Boolean);
        if ((yield* probeFlag(args, OVERRIDE)) === "unrecognized") {
          unrecognized.push(commandPath);
        }
      }
      expect(unrecognized).toEqual([]);
    }),
  );

  it.effect.each(blockedForms)("$form withholds the held release without the override", (row) =>
    Effect.gen(function* () {
      const { workspace, heldVersion, keptVersion } = yield* row.fixture(cleanups);

      const outcome = yield* row.run(workspace).pipe(Effect.result);

      const reported = Result.isFailure(outcome)
        ? JSON.stringify(outcome.failure)
        : JSON.stringify(workspace.rendererState.results);
      // The machine record names the reason `minimum-release-age`; a refusal
      // renders the same policy in prose.
      expect(reported).toMatch(/minimum[ -]release[ -]age/iu);
      expect(workspace.readLockfileText()).not.toContain(`version = "${heldVersion}"`);
      if (keptVersion !== undefined) {
        expect(workspace.readLockfileText()).toContain(`version = "${keptVersion}"`);
      }
    }),
  );

  it.effect.each(blockedForms)("$form takes the held release with the override", (row) =>
    Effect.gen(function* () {
      const { workspace, heldVersion } = yield* row.fixture(cleanups, "ignore");

      yield* row.run(workspace);

      expect(workspace.rendererState.results.at(-1)).toMatchObject({
        result: {
          releaseAgeBypassCount: 1,
          releaseAgeBypasses: [
            {
              target: FQN,
              candidateVersion: heldVersion,
              admission: "admitted",
              bypassCause: "ignore-flag",
            },
          ],
        },
      });
      expect(workspace.readLockfileText()).toContain(`version = "${heldVersion}"`);
    }),
  );
});
