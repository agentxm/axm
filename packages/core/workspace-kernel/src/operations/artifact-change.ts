/**
 * Change classification for a workspace-managed artifact.
 *
 * Names how one on-disk artifact fared during an operation. Owned by the
 * workspace state vocabulary so plan presentation, agent projection, and
 * read-model consumers share one definition.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Schema from "effect/Schema";

export const ArtifactChangeSchema = Schema.Literals([
  "created",
  "updated",
  "unchanged",
  "removed",
] as const);

export type ArtifactChange = typeof ArtifactChangeSchema.Type;

/** A forecast describes intent, independently of readiness and execution. */
export const ProposedChangeSchema = Schema.Literals([
  ...ArtifactChangeSchema.literals,
  "skipped",
  "not-applicable",
  "unknown",
]);
export type ProposedChange = typeof ProposedChangeSchema.Type;

export const proposesChange = (proposal: ProposedChange | undefined) =>
  proposal === "created" || proposal === "updated" || proposal === "removed";

/** A shared target appears once even when several contributors affect it. */
export const mergeArtifactChange = (
  current: ArtifactChange,
  next: ArtifactChange,
): ArtifactChange => {
  if (current === "created" || next === "created") return "created";
  if (current === "updated" || next === "updated") return "updated";
  if (current === "removed" || next === "removed") return "removed";
  return "unchanged";
};
