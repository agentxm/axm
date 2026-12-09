/**
 * Which accepted members a Pack graph transition withdraws.
 *
 * The accepted Pack row records the members the last transition resolved. A
 * transition to a new member list withdraws each of them that the new list no
 * longer names and no other origin still requires. Planning the transition
 * and deciding that a Pack is already current ask this one question.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { parseExtensionFqnParts } from "@agentxm/extension-model/unstable/extensions";
import {
  extensionRefName,
  type ExtensionRef,
} from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import type { PackRef } from "@agentxm/extension-model/unstable/extensions/refs/pack";
import { installRefused } from "@agentxm/workspace-kernel/operations";
import { targetFromRef } from "@agentxm/workspace-kernel/reconciliation";
import {
  LockfileReader,
  acceptedLockedResolutionRef,
  isRequiredByAnotherOrigin,
  type DesiredStateGraph,
  type HookExtensionTarget,
  type KnowledgeExtensionTarget,
  type McpServerExtensionTarget,
  type RuleExtensionTarget,
  type SkillExtensionTarget,
  type SubagentExtensionTarget,
} from "@agentxm/workspace-kernel/workspace-state";

/** A member a Pack may declare: every installable type but a Pack. */
export type PackDependencyTarget =
  | SkillExtensionTarget
  | McpServerExtensionTarget
  | SubagentExtensionTarget
  | RuleExtensionTarget
  | HookExtensionTarget
  | KnowledgeExtensionTarget;

/** One accepted member a Pack transition withdraws. */
interface DroppedPackDependency {
  readonly target: PackDependencyTarget;
  /** The accepted version the member leaves, when its source has one. */
  readonly previousVersion?: string;
}

/**
 * The accepted members of `pack` and those a transition to `refs` withdraws.
 * A previous member is one the accepted Pack row lists, that `graph` holds,
 * and whose accepted locked ref reconstructs; it is dropped when `refs` no
 * longer resolves to it and no other origin requires it. A Pack whose
 * accepted row is absent has no previous members.
 */
export const packMemberWithdrawals = Effect.fnUntraced(function* (args: {
  readonly pack: PackRef;
  readonly graph: DesiredStateGraph;
  readonly refs: ReadonlyArray<ExtensionRef>;
}) {
  const packIdentity = `${args.pack.owner}/packs/${args.pack.name}`;
  const acceptedPack = yield* (yield* LockfileReader).acceptedEntry("pack", args.pack.name).pipe(
    Effect.mapError((cause) =>
      installRefused({
        category: "internal",
        detail: `The accepted dependencies for Pack ${packIdentity} could not be read`,
        cause,
      }),
    ),
  );
  const previousMemberIdentities = new Set(
    Object.keys(Option.isSome(acceptedPack) ? acceptedPack.value.dependencies : {}).flatMap(
      (fqn) => {
        const member = parseExtensionFqnParts(fqn);
        return member === undefined || member.type === "pack"
          ? []
          : [`${member.type}:${member.name}`];
      },
    ),
  );
  const previousMembers = yield* Effect.forEach(
    args.graph.nodes.filter(
      (node) => node.type !== "pack" && previousMemberIdentities.has(`${node.type}:${node.name}`),
    ),
    (node) =>
      acceptedLockedResolutionRef({ type: node.type, name: node.name }).pipe(
        Effect.mapError((cause) =>
          installRefused({
            category: "internal",
            detail: `The accepted source for pack member ${node.identity} could not be reconstructed`,
            cause,
          }),
        ),
        Effect.map(
          Option.match({
            onNone: () => [],
            onSome: (ref) => [{ ref, retained: isRequiredByAnotherOrigin(node, [packIdentity]) }],
          }),
        ),
      ),
    { concurrency: 1 },
  ).pipe(Effect.map((members) => members.flat()));

  const next = new Set(
    args.refs.flatMap((ref) =>
      ref.type === "pack" ? [] : [`${ref.type}:${extensionRefName(ref)}`],
    ),
  );
  const dropped: ReadonlyArray<DroppedPackDependency> = previousMembers.flatMap(
    ({ ref, retained }) => {
      if (ref.type === "pack" || retained || next.has(`${ref.type}:${ref.name}`)) return [];
      return [
        {
          target: targetFromRef(ref),
          ...(ref.refType === "registry" || ref.refType === "workspace"
            ? { previousVersion: ref.version }
            : {}),
        },
      ];
    },
  );
  return { previousMembers, dropped };
});
