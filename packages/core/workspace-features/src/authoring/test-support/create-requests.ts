/**
 * The creation request for one extension type, with the per-type options a
 * specification does not vary.
 *
 * The rules that sweep every type — create-only refusal, workspace ownership —
 * are about what creation shares, not about what each scaffold takes, so the
 * type-specific fields are supplied once here rather than in every example.
 *
 * @internal Test-only. Not part of the package's public API.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { PlanExecution } from "@agentxm/workspace-kernel/operations";

import {
  CreateExtension,
  type CreatableExtensionType,
  type CreateExtensionRequest,
} from "../create/create-extension.js";
import {
  applyExecution,
  authoringWorkspaceEnvironment,
  makeAuthoringWorkspace,
  previewExecution,
} from "./authoring-workspace.js";

/** A creation request for `type` under `name`, with an optional owner override. */
export const createRequestFor = (
  type: CreatableExtensionType,
  name: string,
  owner: Option.Option<string> = Option.none(),
): CreateExtensionRequest => {
  switch (type) {
    case "skill":
    case "subagent":
    case "pack":
      return { type, name, owner };
    case "rule":
      return { type, name, owner, title: Option.none() };
    case "knowledge":
      return { type, name, owner, description: Option.none() };
    case "hook":
      return {
        type,
        name,
        owner,
        runtime: "bash",
        protocol: "claude-code",
        event: "PreToolUse",
        matcher: Option.none(),
      };
    case "mcp-server":
      return { type, name, owner, description: Option.none(), nonInteractive: true };
  }
};

/** Each example previews and applies the same request in its own temporary project. */
export const creationFixture = (
  type: CreatableExtensionType,
  name: string,
  agents: ReadonlyArray<string> = ["claude-code"],
) =>
  Effect.gen(function* () {
    const workspace = yield* Effect.acquireRelease(
      Effect.sync(() => makeAuthoringWorkspace({ owner: "@acme", agents })),
      (workspace) => Effect.sync(workspace.cleanup),
    );
    const { layer, interaction } = authoringWorkspaceEnvironment(workspace);
    const create = (execution: PlanExecution, owner?: string) =>
      CreateExtension.prepare(createRequestFor(type, name, Option.fromUndefinedOr(owner))).pipe(
        Effect.flatMap((candidate) => CreateExtension.previewOrApply(candidate, execution)),
        Effect.provide(layer),
      );
    return {
      workspace,
      interaction,
      preview: (owner?: string) => create(previewExecution, owner),
      apply: create(applyExecution),
    };
  });
