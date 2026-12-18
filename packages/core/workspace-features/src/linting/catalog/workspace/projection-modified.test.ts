import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions/common";
import {
  managedOutputDigest,
  type ManagedOutputDigestObservation,
} from "@agentxm/workspace-kernel/projection";
import {
  ManagedOutputPathSchema,
  UNCONSTRAINED_DESIRED_NODE,
  type DesiredExtensionNode,
  type DesiredStateGraph,
} from "@agentxm/workspace-kernel/workspace-state";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import { contextFor, validLockfile, validSettings } from "./conformance/test-helpers.js";
import { projectionModifiedRule } from "./projection-modified.js";

const modified = (
  kind: ManagedOutputDigestObservation["kind"],
  path: string,
): Effect.Effect<ManagedOutputDigestObservation> =>
  Effect.gen(function* () {
    return {
      kind,
      path: ManagedOutputPathSchema.make(path),
      recorded: yield* managedOutputDigest("written"),
      observed: yield* managedOutputDigest("edited"),
    };
  });

const node = (
  type: ExtensionType,
  name: string,
  authority: "workspace" | "bundled",
): DesiredExtensionNode => ({
  type,
  name,
  identity: { authority, fqn: `@acme/${type}s/${name}` },
  enabled: true,
  origins: [],
  source: name,
  constraint: UNCONSTRAINED_DESIRED_NODE,
});

const graph = (nodes: ReadonlyArray<DesiredExtensionNode>): DesiredStateGraph => ({
  nodes,
  mcpSourceClosures: [],
  problems: [],
  packMembership: [],
});

const contextWith = (args: {
  readonly observations: ReadonlyArray<ManagedOutputDigestObservation>;
  readonly nodes?: ReadonlyArray<DesiredExtensionNode>;
  readonly canonicalPaths?: Readonly<Record<string, string>>;
}) =>
  contextFor({ settings: validSettings(), lockfile: validLockfile }).pipe(
    Effect.map((context): WorkspaceRuleContext => ({
      ...context,
      projectionOutputs: Effect.succeed(args.observations.map(Result.succeed)),
      health: {
        desiredState: Effect.succeed(graph(args.nodes ?? [])),
        canonicalObservations: Effect.succeed(
          (args.nodes ?? []).map((desired) => ({
            desired,
            observation: {
              type: desired.type,
              name: desired.name,
              status: "usable" as const,
              ...(args.canonicalPaths?.[desired.name] === undefined
                ? {}
                : { path: args.canonicalPaths[desired.name] }),
            },
          })),
        ),
      },
    })),
  );

const messages = (context: WorkspaceRuleContext) =>
  projectionModifiedRule
    .check(context)
    .pipe(Effect.map((findings) => findings.map(({ message }) => message)));

const PREFIX = "differs from what AXM last wrote; AXM replaces it when its inputs change.";

describe("workspace/projection-modified", () => {
  it.effect("names every Rule contributor, forking acquired ones and editing authored ones", () =>
    Effect.gen(function* () {
      const context = yield* contextWith({
        observations: [yield* modified("rules", "AGENTS.md")],
        nodes: [node("rule", "style", "bundled"), node("rule", "local", "workspace")],
        canonicalPaths: { local: "/workspace/rules/local" },
      });
      expect(yield* messages(context)).toEqual([
        `\`AGENTS.md\` ${PREFIX} The region is generated from: @acme/rules/style (run \`axm fork @acme/rules/style <new-extension>\` and edit the fork), @acme/rules/local (edit \`rules/local\`).`,
      ]);
    }),
  );
});
