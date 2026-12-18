/**
 * Subagent subject: the canonical subject over `settings.subagents`,
 * `axm.lock` `subagents`, the canonical-extensions scanner, and the agent-dir
 * scanner over subagent-rendering agents.
 *
 * Single-file subagent surfaces (e.g., `roo`'s `.roomodes`) emit one
 * occurrence per file path; the file itself is the materialization.
 */

import * as Effect from "effect/Effect";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import type { AgentDirOccurrence } from "../scanners/types.js";
import { filterMapOccurrences } from "./observed-helpers.js";
import {
  canonicalObservations,
  makeCanonicalSubjectApi,
  type ObservedExtension,
  type CanonicalOrigin,
  type CanonicalSubjectApi,
  type CanonicalSubjectDeps,
  type WorkspaceExtensionRecord,
} from "./canonical-subject.js";

export type ObservedSubagent = ObservedExtension<
  "subagent",
  | CanonicalOrigin<"subagent">
  | { readonly _tag: "agent-subagent-dir"; readonly agentId: ConfigurableAgentId }
>;
export type WorkspaceSubagentRecord = WorkspaceExtensionRecord<"subagent", ObservedSubagent>;
export type SubagentExtensionsApi = CanonicalSubjectApi<"subagent", ObservedSubagent>;

export interface SubagentExtensionsApiDeps extends CanonicalSubjectDeps {
  readonly scanners: CanonicalSubjectDeps["scanners"] & {
    readonly agentDir: Effect.Effect<ReadonlyArray<AgentDirOccurrence>>;
  };
}

export const makeSubagentExtensionsApi = ({
  scope,
  loaders,
  scanners,
}: SubagentExtensionsApiDeps): Effect.Effect<SubagentExtensionsApi> =>
  makeCanonicalSubjectApi("subagent", {
    scope,
    loaders,
    observed: Effect.zipWith(
      canonicalObservations("subagent", scope, scanners.canonical),
      scanners.agentDir,
      (canonical, agentDir): ReadonlyArray<ObservedSubagent> => [
        ...canonical,
        // A native file carries no provenance: it belongs to the package of its name.
        ...filterMapOccurrences(agentDir, "subagent", (occurrence): ObservedSubagent => ({
          key: { scope, type: "subagent", name: occurrence.name },
          origin: { _tag: "agent-subagent-dir", agentId: occurrence.agentId },
          contentRoot: occurrence.contentLocation,
          packageRoot: null,
        })),
      ],
    ),
  });
