import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { CliConfig, Command, GlobalFlag } from "effect/cli";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { makeAxmSkillCompatibilityPolicyLayer } from "@agentxm/cli-maintenance/official-skill/composition";

import { rootCommand } from "../app.js";
import { TEST_VERSION, collectHelpFiles } from "../test-support/command-tree-test-helpers.js";
import { makeCliTestContext } from "../test-support/test-helpers.js";
import { DeviceLoginInteractionTest } from "@agentxm/registry-access/testing";

import { defineSpecification } from "@agentxm/specification-metadata";

export const specification = defineSpecification({
  requirement: "cli/agent-selection-is-membership-or-filter",
  title: "The agent option configures workspace membership or filters inspection",
  statement:
    "A command shall accept the agent option only to choose the workspace's configured agents or to filter read-only inspection, shall reject an unsupported identifier supplied through that option before any work begins, and shall not use that option to narrow the agents for one extension. Subagent inspection shall reject combining the agent filter with target rendering.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "agent-interoperability", "actionable-diagnostics"],
  methods: ["contract", "example"],
  derivedFrom: [
    "axm init --agent",
    "axm install --agent",
    "axm list --agent",
    "axm skills list --agent",
    "axm subagents list --agent",
    "cli/sync/realizes-desired-state",
    "cli/agents/membership-changes-realize-affected-outputs",
  ],
  supersedes: [],
  assumptions: [
    "The agent catalog shipped with the CLI is the only source of supported agent identifiers, so an identifier outside it can be refused without consulting the workspace.",
  ],
  openQuestions: [],
});

/**
 * The commands that expose the --agent option choose workspace
 * membership at setup, first installation or first handoff, and inspection filtering.
 * Installation does not narrow an extension to a subset of workspace agents.
 */
const AGENT_SELECTION_COMMANDS = [
  "axm init",
  "axm install",
  "axm list",
  "axm show",
  "axm check",
  "axm skills handoff",
  "axm skills install",
  "axm subagents install",
  "axm mcps install",
  "axm rules install",
  "axm hooks install",
  "axm knowledge install",
  "axm packs install",
  "axm skills list",
  "axm skills show",
  "axm skills check",
  "axm subagents list",
  "axm subagents show",
  "axm subagents check",
  "axm mcps list",
  "axm mcps show",
  "axm mcps check",
  "axm rules list",
  "axm rules show",
  "axm rules check",
  "axm hooks list",
  "axm hooks show",
  "axm hooks check",
  "axm knowledge list",
  "axm knowledge show",
  "axm knowledge check",
  "axm packs list",
  "axm packs show",
  "axm packs check",
] as const;

const failureTag = (failure: unknown): string | undefined =>
  typeof failure === "object" &&
  failure !== null &&
  "_tag" in failure &&
  typeof failure._tag === "string"
    ? failure._tag
    : undefined;

/** Parse failures either surface directly or ride inside a help request. */
const parseFailures = (failure: unknown): ReadonlyArray<unknown> =>
  typeof failure === "object" &&
  failure !== null &&
  failureTag(failure) === "ShowHelp" &&
  "errors" in failure &&
  Array.isArray(failure.errors)
    ? failure.errors
    : [failure];

const PARSE_FAILURE_TAGS = new Set(["InvalidValue", "UnrecognizedOption", "UserError"]);

const describeFailure = (failure: unknown): string =>
  `${String(failure)} ${JSON.stringify(failure)}`;

describe("Agent selection surface", () => {
  it.effect("only membership and read-only inspection commands offer an agent selection", () =>
    Effect.gen(function* () {
      const helpFiles = yield* collectHelpFiles();
      const offering: string[] = [];
      for (const [commandPath, doc] of helpFiles) {
        if (doc.flags.some((flag) => flag.name === "agent")) {
          offering.push(commandPath);
        }
      }
      expect(offering.sort()).toEqual([...AGENT_SELECTION_COMMANDS].sort());
    }),
  );
});

describe("Unsupported agent identifiers", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  // One row per command builder that declares the option: per-type list, show,
  // and check commands share the list builder and the root show and check
  // builders; subagent show assembles its own command.
  const rejectionRows = [
    {
      command: "axm init",
      args: ["init", "--yes", "--scope", "project", "--non-interactive", "--agent", "bogus"],
    },
    { command: "axm install", args: ["install", "./skills", "--agent", "bogus"] },
    { command: "axm list", args: ["list", "--outdated", "--agent", "bogus"] },
    { command: "axm show", args: ["show", "example", "--agent", "bogus"] },
    { command: "axm check", args: ["check", "example", "--agent", "bogus"] },
    { command: "axm skills list", args: ["skills", "list", "--agent", "bogus"] },
    { command: "axm subagents show", args: ["subagents", "show", "example", "--agent", "bogus"] },
  ] as const;

  it.effect.each(rejectionRows)(
    "$command refuses an unsupported agent identifier before any work begins",
    (row) =>
      Effect.gen(function* () {
        // An empty directory with no workspace: any work at all would either
        // create files or report a result, and neither may happen.
        const directory = fs.realpathSync(
          fs.mkdtempSync(path.join(os.tmpdir(), "axm-spec-agent-selection-")),
        );
        cleanups.push(() => fs.rmSync(directory, { recursive: true, force: true }));
        const context = makeCliTestContext({ machine: true, flags: { json: true } });
        // The product registers help as its only built-in flag; the parser default
        // would add a version flag whose alias collides with the verbose flag.
        // The remaining services satisfy the command tree's static requirements;
        // a parse failure never reaches them.
        const parserLayer = Layer.mergeAll(
          context.baseLayer,
          CliConfig.layer({ builtIns: [GlobalFlag.Help] }),
          makeAxmSkillCompatibilityPolicyLayer(TEST_VERSION),
          DeviceLoginInteractionTest().layer,
        );

        const failure = yield* Command.runWith(rootCommand, {
          version: TEST_VERSION,
          renderErrors: false,
        })(["--directory", directory, ...row.args]).pipe(Effect.provide(parserLayer), Effect.flip);

        const failures = parseFailures(failure);
        expect(failures.length).toBeGreaterThan(0);
        for (const parseFailure of failures) {
          expect(PARSE_FAILURE_TAGS.has(failureTag(parseFailure) ?? "")).toBe(true);
          expect(describeFailure(parseFailure)).toContain("bogus");
        }
        expect(context.rendererState.results).toEqual([]);
        expect(fs.readdirSync(directory)).toEqual([]);
      }),
  );
});
