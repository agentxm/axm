/**
 * Settings writer: every settings-only mutation of the selected scope —
 * owner, registries, instruction-file configuration, agent membership, and
 * one configured entry at a time. Each write protects the settings file with
 * the active transaction, publishes atomically, and is serialized by the
 * workspace's mutation mutex.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as ServiceMap from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import type * as Semaphore from "effect/Semaphore";

import { ConfigurableAgentIdSchema } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import type {
  InstructionsConfigValue,
  Settings,
  SourceHostConfig,
} from "../desired/settings/schema.js";
import { WorkspaceDocuments, type WorkspaceDocumentsService } from "./documents.js";
import { settingsEntries, type SettingsEntryByType } from "./entry-accessors.js";
import { InvalidAgentId, SettingsEntryMissing } from "./errors.js";
import { withLayoutOwner, type WorkspaceLayout } from "./layout.js";
import { WorkspaceLocation, type WorkspaceLocationService } from "./location.js";
import type { WorkspaceSettingsMutationFailure } from "./contracts.js";
import { WorkspaceStateShared, publishSettingsChange, withWorkspaceStateWrite } from "./shared.js";

type Write<A = void, E = never> = Effect.Effect<A, WorkspaceSettingsMutationFailure | E>;

export interface SettingsWriterService {
  /** Record the owner in the selected scope's settings and in the resolved layout. */
  readonly setOwner: (owner: Handle) => Write<WorkspaceLayout>;
  /** Append a source to the selected scope's settings. */
  readonly addConfiguredSource: (source: SourceHostConfig) => Write;
  /** Set instruction-file config. `false` is explicit manual mode. */
  readonly setInstructionsConfig: (config: InstructionsConfigValue) => Write;
  /** Append an agent ID when absent. Fails typed when the ID is not configurable. */
  readonly addConfiguredAgent: (agentId: string) => Write<void, InvalidAgentId>;
  /** Remove an agent ID when present. Fails typed when the ID is not configurable. */
  readonly removeConfiguredAgent: (agentId: string) => Write<void, InvalidAgentId>;
  /** Set an entry, optionally deriving it from the settings admitted under the mutation mutex. */
  readonly setEntry: <T extends InstallableExtensionType, E = never, R = never>(
    type: T,
    name: string,
    entry:
      | SettingsEntryByType[T]
      | ((
          current: SettingsEntryByType[T] | undefined,
          settings: Settings,
        ) => Effect.Effect<SettingsEntryByType[T], E, R>),
    options?: { readonly roundTrip?: boolean },
  ) => Effect.Effect<void, WorkspaceSettingsMutationFailure | E, R>;
  /**
   * Update one configured entry. A missing skill or MCP server entry fails
   * typed; a missing entry of any other type is a no-op.
   */
  readonly updateEntry: <T extends InstallableExtensionType>(
    type: T,
    name: string,
    update: (entry: SettingsEntryByType[T]) => SettingsEntryByType[T],
  ) => Write<void, SettingsEntryMissing>;
  /** Remove one configured entry. No-op when absent. */
  readonly removeEntry: (type: InstallableExtensionType, name: string) => Write;
}

export class SettingsWriter extends ServiceMap.Service<SettingsWriter, SettingsWriterService>()(
  "@agentxm/workspace-kernel/workspace-state/workspace/settings-writer/SettingsWriter",
) {}

/** Entry types whose update of a missing entry is a typed failure. */
const missingEntryFailure = (
  type: InstallableExtensionType,
  name: string,
): Option.Option<SettingsEntryMissing> =>
  type === "skill" || type === "mcp-server"
    ? Option.some(new SettingsEntryMissing({ entryType: type, name }))
    : Option.none();

const makeSettingsWriter = (
  location: WorkspaceLocationService,
  documents: WorkspaceDocumentsService,
  mutex: Semaphore.Semaphore,
): SettingsWriterService => {
  const current = documents.settings();
  const write = publishSettingsChange(location, documents);
  const serialized = withWorkspaceStateWrite(mutex, "settings");
  const validAgentId = (agentId: string) =>
    Schema.decodeUnknownEffect(ConfigurableAgentIdSchema)(agentId).pipe(
      Effect.mapError((cause) => new InvalidAgentId({ agentId, cause })),
    );

  return {
    setOwner: (owner) =>
      serialized(
        Effect.gen(function* () {
          const settings = yield* current;
          yield* write(settings, { ...settings, owner });
          return yield* Ref.updateAndGet(location.layout, (layout) =>
            withLayoutOwner(layout, owner),
          );
        }),
      ).pipe(Effect.withSpan("SettingsWriter.setOwner")),
    addConfiguredSource: (source) =>
      serialized(
        Effect.gen(function* () {
          const settings = yield* current;
          yield* write(settings, { ...settings, sources: [...(settings.sources ?? []), source] });
        }),
      ).pipe(Effect.withSpan("SettingsWriter.addConfiguredSource")),
    setInstructionsConfig: (config) =>
      serialized(
        Effect.flatMap(current, (settings) =>
          write(settings, { ...settings, instructionFiles: config }),
        ),
      ).pipe(Effect.withSpan("SettingsWriter.setInstructionsConfig")),
    addConfiguredAgent: (agentId) =>
      serialized(
        Effect.gen(function* () {
          const validId = yield* validAgentId(agentId);
          const settings = yield* current;
          const agents = settings.agents ?? [];
          if (agents.includes(validId)) return;
          yield* write(settings, { ...settings, agents: [...agents, validId] });
        }),
      ),
    removeConfiguredAgent: (agentId) =>
      serialized(
        Effect.gen(function* () {
          const validId = yield* validAgentId(agentId);
          const settings = yield* current;
          const agents = settings.agents ?? [];
          if (!agents.includes(validId)) return;
          yield* write(settings, {
            ...settings,
            agents: agents.filter((configured) => configured !== validId),
          });
        }),
      ),
    setEntry: (type, name, entry, options) =>
      serialized(
        Effect.gen(function* () {
          const settings = yield* current;
          const accessor = settingsEntries[type];
          const next =
            typeof entry === "function"
              ? yield* entry(accessor.entries(settings)[name], settings)
              : entry;
          yield* write(settings, accessor.set(settings, name, next), options);
        }),
      ).pipe(Effect.withSpan("SettingsWriter.setEntry")),
    updateEntry: (type, name, update) =>
      serialized(
        Effect.gen(function* () {
          const settings = yield* current;
          const accessor = settingsEntries[type];
          const existing = accessor.entry(settings, name);
          if (Option.isNone(existing)) {
            const failure = missingEntryFailure(type, name);
            return Option.isSome(failure) ? yield* failure.value : undefined;
          }
          yield* write(settings, accessor.set(settings, name, update(existing.value)));
        }),
      ).pipe(Effect.withSpan("SettingsWriter.updateEntry")),
    removeEntry: (type, name) =>
      serialized(
        Effect.gen(function* () {
          const settings = yield* current;
          const accessor = settingsEntries[type];
          if (accessor.entries(settings)[name] === undefined) return;
          yield* write(settings, accessor.remove(settings, name));
        }),
      ).pipe(Effect.withSpan("SettingsWriter.removeEntry")),
  };
};

export const SettingsWriterLive: Layer.Layer<
  SettingsWriter,
  never,
  WorkspaceLocation | WorkspaceDocuments | WorkspaceStateShared
> = Layer.effect(
  SettingsWriter,
  Effect.gen(function* () {
    const location = yield* WorkspaceLocation;
    const shared = yield* WorkspaceStateShared;
    return makeSettingsWriter(location, yield* WorkspaceDocuments, shared.mutex);
  }),
);
