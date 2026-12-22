/** Accepted refs for an explicit request that repeats existing intent. */
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { ExtensionType } from "@agentxm/extension-model/unstable/extensions";
import {
  parseExtensionFqnParts,
  parseRegistrySourceRef,
} from "@agentxm/extension-model/unstable/extensions";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { gitDeclarationContains } from "@agentxm/extension-model/unstable/sources/forge-grammar";
import type { Source } from "@agentxm/extension-model/unstable/sources/types";
import { sameRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import type { VersionRange } from "@agentxm/extension-model/unstable/version-constraints";
import { acceptedConfiguredResolution } from "@agentxm/workspace-kernel/resolution";
import { DesiredStateReader, desiredExtensionKey } from "@agentxm/workspace-kernel/workspace-state";
import {
  resolveSource,
  withSharedAcceptedSourceAcquisitions,
} from "@agentxm/workspace-kernel/sources";
import { configuredEntryResolutionRefused } from "@agentxm/workspace-kernel/reconciliation";

const sameSource = (left: Source, right: Source): boolean => {
  switch (left.type) {
    case "registry":
      return (
        right.type === "registry" &&
        sameRegistryEndpoint(left.location, right.location) &&
        Option.getOrUndefined(left.owner) === Option.getOrUndefined(right.owner)
      );
    case "git":
      return right.type === "git" && gitDeclarationContains(right, left);
    case "local":
      return right.type === "local" && left.path === right.path;
    case "package":
      return (
        right.type === "package" &&
        left.ecosystem === right.ecosystem &&
        left.key === right.key &&
        left.path === right.path &&
        (right.identity === undefined || right.identity === left.identity)
      );
    case "http":
      return (
        right.type === "http" &&
        left.url.href === right.url.href &&
        left.kind === right.kind &&
        // Only a complete named repeat reaches this comparison. The desired
        // binding supplies the selected archive entry when the URL omits it.
        (left.entry === right.entry || (left.kind === "archive" && right.entry === undefined))
      );
    case "workspace":
      return false;
  }
};

/** Broad discovery remains discovery; only a complete named selection can skip it. */
export const acceptedInstallRequestRefs = (args: {
  readonly type: ExtensionType;
  readonly source: Source;
  readonly names: ReadonlyArray<string>;
  readonly versionRange: Option.Option<VersionRange>;
  readonly localName?: string;
}) =>
  Effect.gen(function* () {
    if (args.names.length === 0 || args.names.some((name) => name.includes("*"))) return [];
    const graph = yield* DesiredStateReader.graph;
    const selections = [];
    for (const name of args.names) {
      const desired = graph.nodes.find(
        (node) => node.type === args.type && node.name === (args.localName ?? name),
      );
      if (desired?.source === undefined || desired.identity.authority === "workspace") return [];
      // A local MCP connection name is not the selected extension identity.
      // Reusing the alias for another extension is changed install intent.
      if (parseExtensionFqnParts(desiredExtensionKey(desired.identity))?.name !== name) return [];
      const range = parseRegistrySourceRef(desired.source)?.versionRange;
      if (range !== Option.getOrUndefined(args.versionRange)) return [];
      const source = yield* resolveSource(desired.source, { expectedType: args.type });
      if (!sameSource(source, args.source)) return [];
      selections.push(desired);
    }

    // Finish matching the whole request before fetching any absent selection.
    const refs: Array<ExtensionRef> = [];
    for (const desired of selections) {
      const accepted = yield* acceptedConfiguredResolution({
        type: args.type,
        name: desired.name,
        desired,
      });
      if (Option.isNone(accepted)) return [];
      const ref = accepted.value.ref;
      // Source selection matches the package name; finalization applies the
      // requested connection alias after that selection.
      refs.push(
        ref.type === "mcp-server" ? { ...ref, server: { ...ref.server, name: ref.name } } : ref,
      );
    }
    return refs;
  }).pipe(
    // Packages restored from one accepted Git commit or HTTP artifact fetch it
    // once for this request; each still checks and selects its own package.
    withSharedAcceptedSourceAcquisitions,
    Effect.mapError(configuredEntryResolutionRefused("requested extension")),
  );
