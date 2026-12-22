import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import {
  formatFqn,
  parseSourceQualifiedRegistrySourcePatternParts,
} from "@agentxm/extension-model/unstable/extensions";
import type { HookConfigurationValues } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import type { ExtensionRef } from "@agentxm/extension-model/unstable/extensions/refs/extension-ref";
import { sameRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import {
  AcceptedResolutionWriter,
  DesiredStateReader,
  SettingsWriter,
  lockEntryToSourceParams,
  prepareWorkspaceRead,
  type LockEntryByType,
  type Settings,
} from "../../workspace-state/index.js";

/**
 * The Registry locator a declaration records: the author's spelling when the
 * current settings entry already declares the same binding, with only its
 * range replaced; otherwise the locator qualified by the resolved source.
 *
 * "The same binding" is the desired-state graph's canonical identity: the
 * node that entry declares is held under Registry authority with the resolved
 * FQN at the resolved endpoint. Which configured alias spells that endpoint
 * takes no part, so a bare entry stays bare, an entry qualified by any alias
 * of the endpoint keeps that alias, and an entry bound to another endpoint or
 * package is rewritten.
 */
const registryDeclarationSource = (args: {
  readonly ref: Extract<ExtensionRef, { readonly refType: "registry" }>;
  readonly name: string;
  readonly versionRange: Option.Option<string>;
  readonly current: string | undefined;
  readonly settings: Settings;
}) =>
  Effect.gen(function* () {
    const { ref } = args;
    const fqn = formatFqn({ owner: ref.owner, type: ref.type, name: ref.name });
    const unqualified = `${fqn}${Option.isSome(args.versionRange) ? `@${args.versionRange.value}` : ""}`;
    const qualified = `${ref.source.name}:${unqualified}`;
    const current = args.current;
    if (current === undefined) return qualified;
    const graph = yield* prepareWorkspaceRead(
      (yield* DesiredStateReader).graph({ settings: args.settings }),
      "documents",
    );
    const node = graph.nodes.find(
      (candidate) =>
        candidate.type === ref.type &&
        candidate.name === args.name &&
        candidate.origins.some((origin) => origin.type === "settings" && origin.source === current),
    );
    const identity = node?.identity;
    const sameBinding =
      identity?.authority === "registry" &&
      identity.fqn === fqn &&
      identity.registry.endpoint !== undefined &&
      sameRegistryEndpoint(identity.registry.endpoint, ref.source.location);
    const spelledSource = parseSourceQualifiedRegistrySourcePatternParts(current)?.sourceName;
    if (!sameBinding || spelledSource === undefined) return qualified;
    return Option.match(spelledSource, {
      onNone: () => unqualified,
      onSome: (alias) => `${alias}:${unqualified}`,
    });
  });

export interface AcceptedMaterialization<TRef extends ExtensionRef> {
  readonly key: string;
  readonly entry: LockEntryByType[TRef["type"]];
}

/** Intent is a reconciliation decision, independent of recording accepted facts. */
export const declareMaterialization = <TRef extends ExtensionRef>(args: {
  readonly ref: TRef;
  readonly name: string;
  readonly versionRange: Option.Option<string>;
  readonly hookConfiguration?: HookConfigurationValues | undefined;
  readonly resolution: Option.Option<AcceptedMaterialization<TRef>>;
}) =>
  Effect.gen(function* () {
    const writer = yield* SettingsWriter;
    const { ref, name } = args;
    // The MCP install operation declares its connection row. This generic
    // declaration path still serves source transitions such as demote.
    // Inline and workspace MCP definitions already carry their desired authority.
    if (ref.type === "mcp-server" && ref.refType !== "registry") return;
    const sourceFor = (current: string | undefined, settings: Settings) =>
      Option.match(args.resolution, {
        onNone: () => Effect.succeed("workspace"),
        onSome: ({ entry }) =>
          entry.source.type === "registry" && ref.refType === "registry"
            ? registryDeclarationSource({
                ref,
                name,
                versionRange: args.versionRange,
                current,
                settings,
              })
            : Effect.succeed(printSourceParams(lockEntryToSourceParams(entry))),
      });
    // Declaring a materialization intentionally creates acquisition intent.
    // Where an entry already carried member preferences, they cross over; the
    // markers that only exist to prove a configuration entry declares nothing
    // do not.
    if (ref.type === "mcp-server")
      return yield* writer.setEntry("mcp-server", name, (current, settings) =>
        sourceFor(current?.kind === "sourced" ? current.source : undefined, settings).pipe(
          Effect.map((source) => ({
            kind: "sourced" as const,
            source,
            enabled: current?.enabled ?? true,
            ...(current?.distribute === undefined ? {} : { distribute: current.distribute }),
            ...(current?.distribution === undefined ? {} : { distribution: current.distribution }),
            ...(current?.bindings === undefined ? {} : { bindings: current.bindings }),
            ...(current?.auth === undefined ? {} : { auth: current.auth }),
          })),
        ),
      );
    yield* writer.setEntry(ref.type, name, (current, settings) => {
      const configuration =
        args.hookConfiguration ??
        (current && "configuration" in current ? current.configuration : undefined);
      return sourceFor(current?.source, settings).pipe(
        Effect.map((source) => ({
          source,
          enabled: current?.enabled ?? true,
          ...(current?.distribute === undefined ? {} : { distribute: current.distribute }),
          ...(ref.type === "hook" && configuration !== undefined ? { configuration } : {}),
          ...(current && "instructionEntry" in current && current.instructionEntry !== undefined
            ? { instructionEntry: current.instructionEntry }
            : {}),
          ...(current && "origin" in current && current.origin !== undefined
            ? { origin: current.origin }
            : {}),
        })),
      );
    });
  });

export const recordMaterialization = <TRef extends ExtensionRef>(args: {
  readonly ref: TRef;
  readonly name: string;
  readonly resolution: Option.Option<AcceptedMaterialization<TRef>>;
  readonly roundTrip?: boolean;
}) =>
  Effect.gen(function* () {
    const writer = yield* AcceptedResolutionWriter;
    if (Option.isSome(args.resolution)) {
      yield* writer.setAccepted(
        args.ref.type,
        args.resolution.value.key,
        args.resolution.value.entry,
        { roundTrip: args.roundTrip === true },
      );
    } else if (args.ref.type !== "mcp-server") {
      yield* writer.removeAccepted(args.ref.type, args.name);
    }
  });
