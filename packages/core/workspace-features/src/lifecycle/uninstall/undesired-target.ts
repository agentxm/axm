/**
 * Refusing to uninstall an installed package the workspace does not configure.
 *
 * Uninstall withdraws desired intent. An installed package that no desired
 * route reaches is not intent to withdraw; sync reconciles it, so uninstall
 * refuses before planning rather than reporting a removal it cannot own.
 */

import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import * as Result from "effect/Result";
import {
  DesiredStateReader,
  desiredNodesForFqn,
  WorkspaceLocation,
  LockfileReader,
  observeInstallRoot,
} from "@agentxm/workspace-kernel/workspace-state";

import {
  parseExtensionFqnParts,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";

import { installRefused, type OperationRefused } from "@agentxm/workspace-kernel/operations";

/** The single extension a literal uninstall selector names. */
export interface UninstallSubject {
  readonly type: InstallableExtensionType;
  readonly name: string;
  /** The owner handle, when the selector spelled a fully qualified name. */
  readonly owner: string | undefined;
}

/**
 * A typed selector, settled once for every kind: what the kind's parser reads
 * and, unless the selector is a glob, the one subject it names.
 */
export interface TypedUninstallSelector {
  /**
   * A name or a glob for the kind's parser. A fully qualified name of the
   * route's type is read as its extension name; a Pack keeps the qualified
   * spelling, because its owner selects among Pack identities.
   */
  readonly selector: string;
  readonly subject: UninstallSubject | undefined;
}

/**
 * Read a typed selector: an extension name, a glob over names, or a fully
 * qualified name of the route's type. A fully qualified name of another type
 * names nothing this route can remove, so it is refused.
 */
export const typedUninstallSelector = (
  type: InstallableExtensionType,
  selector: string,
): Result.Result<TypedUninstallSelector, OperationRefused> => {
  const trimmed = selector.trim();
  if (
    !trimmed ||
    ((trimmed.includes("@") || trimmed.includes("/")) &&
      parseExtensionFqnParts(trimmed) === undefined)
  )
    return Result.fail(
      installRefused({
        category: "validation",
        detail: `Expected a ${type} name, glob or unversioned identity, received ${trimmed}`,
      }),
    );
  if (trimmed.includes("*")) return Result.succeed({ selector: trimmed, subject: undefined });
  const fqn = parseExtensionFqnParts(trimmed);
  if (fqn === undefined)
    return Result.succeed({
      selector: trimmed,
      subject: { type, name: trimmed, owner: undefined },
    });
  if (fqn.type !== type)
    return Result.fail(
      installRefused({
        category: "validation",
        detail: `Expected a ${type} identity, received ${trimmed}`,
      }),
    );
  return Result.succeed({
    selector: type === "pack" ? trimmed : fqn.name,
    subject: { type, name: fqn.name, owner: fqn.owner },
  });
};

const readFailed = (cause: unknown) =>
  installRefused({
    category: "internal",
    detail: "Installed extensions could not be observed",
    cause,
  });

/**
 * Bind a literal to one local declaration before handing its name to the
 * kind planner. Never discard an explicit owner to make a name match.
 */
export const resolveUninstallName = Effect.fnUntraced(function* (subject: UninstallSubject) {
  const graph = yield* DesiredStateReader.graph.pipe(Effect.mapError(readFailed));
  const identity =
    subject.owner === undefined
      ? subject.name
      : `${subject.owner}/${toExtensionTypePlural(subject.type)}/${subject.name}`;
  const local = graph.nodes.find(
    (node) => node.type === subject.type && node.name === subject.name,
  );
  if (subject.owner === undefined) {
    if (local !== undefined) return local.name;
  } else {
    const matches = desiredNodesForFqn(graph, identity);
    if (matches.length > 1)
      return yield* installRefused({
        category: "conflict",
        detail: `${identity} names multiple local declarations. Select one by its local name.`,
      });
    const [match] = matches;
    if (match !== undefined) return match.name;
    if (local !== undefined)
      return yield* installRefused({
        category: "conflict",
        detail: `The configured ${subject.type} "${subject.name}" does not identify ${identity}.`,
      });
  }

  const location = yield* WorkspaceLocation;
  const layout = yield* Ref.get(location.layout);
  const inventory = yield* observeInstallRoot({
    layout: layout,
    graph,
    locks: yield* LockfileReader,
  }).pipe(Effect.mapError(readFailed));
  const installed = inventory.leftovers.some(
    (entry) =>
      entry.type === subject.type &&
      entry.name === subject.name &&
      (subject.owner === undefined || entry.owner === subject.owner),
  );
  if (!installed) return subject.name;
  return yield* installRefused({
    category: "conflict",
    title: "Extension is not configured",
    detail: `${subject.type} ${identity} is installed but not configured; axm sync removes installed extensions that are not configured.`,
    suggestions: [
      {
        description: "Reconcile installed extensions with configured intent",
        invocation: { command: ["sync"], arguments: [] },
      },
    ],
  });
});
