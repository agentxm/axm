import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import { resolveKnowledgeInstructionEntry } from "@agentxm/workspace-kernel/projection";
import * as Schema from "effect/Schema";
import {
  ExtensionTypeSchema,
  parseExtensionFqnParts,
  extensionTypeToPlural,
} from "@agentxm/extension-model/unstable/extensions";
import { printSourceParams } from "@agentxm/extension-model/unstable/sources/printer";
import {
  createNativeLocationTable,
  NativeLocationRecordSchema,
  NativeReaderDeclarationSchema,
  NativeLocationReferenceSchema,
  nativeUnitKey,
  type NativeLocationRecord,
  type NativeReaderDeclaration,
} from "@agentxm/workspace-kernel/locations";
import {
  DesiredStateReader,
  SettingsReader,
  WorkspaceLocation,
  LockfileReader,
  observeWorkspaceExtensionManifest,
  ExtensionInventoryRowSchema,
  ExtensionInventorySchema,
  ExtensionInventoryLifecycleSchema,
  desiredIdentityFqn,
  formatDesiredIdentity,
  lockEntryToSourceParams,
  isRegistryLockEntry,
  lockEntryVersion,
  type DesiredExtensionNode,
  type ExtensionInventory,
  type ExtensionInventoryRow,
  type LockEntry,
} from "@agentxm/workspace-kernel/workspace-state";

import { inspectKnowledgeContents } from "./inventory-inspection.js";

/** Acquisition authority, distinct from workspace management and native placement. */
const ExtensionListSourceSchema = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("registry"),
    locator: Schema.String,
    identity: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literals(["git", "http", "package", "path"]),
    locator: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literals(["workspace", "bundled"]),
    locator: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({ kind: Schema.Literal("unmanaged") }),
  Schema.Struct({ kind: Schema.Literal("unknown"), locator: Schema.optionalKey(Schema.String) }),
]);
const InlineSourceSchema = Schema.Struct({ kind: Schema.Literal("inline") });
export type ExtensionListSource =
  typeof ExtensionListSourceSchema.Type | typeof InlineSourceSchema.Type;

export const InventoryAgentsSchema = Schema.Struct({
  configured: ExtensionInventoryRowSchema.fields.configuredAgents.check(Schema.isUnique()),
  observed: ExtensionInventoryRowSchema.fields.observedAgents.check(Schema.isUnique()),
});

const InstructionEntrySchema = Schema.Struct({
  included: Schema.Boolean,
  reason: Schema.Literals([
    "bundle-disabled",
    "instruction-files-not-configured",
    "instruction-files-disabled",
    "knowledge-instructions-disabled",
    "workspace-excluded",
    "manifest-excluded",
    "included",
  ]),
});
const InspectionSchema = Schema.Union([
  Schema.Struct({
    state: Schema.Literals(["not-requested", "not-applicable"]),
    nativeLocationRefs: Schema.optionalKey(Schema.Array(NativeLocationReferenceSchema)),
  }),
  Schema.Struct({
    state: Schema.Literals(["complete", "partial"]),
    agentOutputStatuses: ExtensionInventoryRowSchema.fields.agentOutputStatuses,
    nativeLocationRefs: Schema.optionalKey(Schema.Array(NativeLocationReferenceSchema)),
    duplicateDiscoveries: ExtensionInventoryRowSchema.fields.duplicateDiscoveries,
    diagnostics: Schema.Array(Schema.String),
    knowledge: Schema.optionalKey(
      Schema.Struct({ concepts: Schema.Number, diagnostics: Schema.Number }),
    ),
  }),
]);

const inventoryFields = {
  name: Schema.String,
  scope: ExtensionInventoryRowSchema.fields.scope,
  fqn: Schema.optionalKey(Schema.String),
  management: ExtensionInventoryLifecycleSchema,
  /** Active contributors, including those shared with a direct declaration. */
  packOrigins: Schema.optionalKey(Schema.Array(Schema.String)),
  /** Pack rows only. Unknown membership is distinct from an empty pack. */
  activeMemberCount: Schema.optionalKey(Schema.NullOr(Schema.Number)),
  enabled: Schema.NullOr(Schema.Boolean),
  version: Schema.optionalKey(Schema.String),
  agents: InventoryAgentsSchema,
  inspection: InspectionSchema,
  observationDiagnostics: ExtensionInventoryRowSchema.fields.observationDiagnostics,
  sourceRoot: Schema.optionalKey(Schema.String),
  instructionEntry: Schema.optionalKey(InstructionEntrySchema),
  // Sourced Rule/Hook and Pack inventory facts extend the common core.
  locked: Schema.optionalKey(Schema.Boolean),
  owner: Schema.optionalKey(Schema.String),
} as const;

const extensionFields = {
  ...inventoryFields,
  installed: Schema.NullOr(Schema.Boolean),
  source: ExtensionListSourceSchema,
};
export const ExtensionListItemSchema = Schema.Union([
  Schema.Struct({
    ...extensionFields,
    type: Schema.Literals(ExtensionTypeSchema.literals.filter((type) => type !== "mcp-server")),
  }),
  Schema.Struct({
    ...extensionFields,
    type: Schema.Literal("mcp-server"),
    localName: Schema.String,
    resolution: Schema.NullOr(
      Schema.Struct({
        kind: Schema.Literal("registry"),
        version: Schema.String,
        integrity: Schema.String,
      }),
    ),
  }),
  Schema.Struct({
    ...inventoryFields,
    type: Schema.Literal("mcp-server"),
    localName: Schema.String,
    management: Schema.Literal("direct"),
    source: InlineSourceSchema,
    configurationPresent: Schema.NullOr(Schema.Boolean).annotate({
      description:
        "Presence of the named connection in native configuration. Null means unknown. Presence alone does not establish agreement with axm.json.",
    }),
  }),
]);
export type ExtensionListItem = typeof ExtensionListItemSchema.Type;

export const ExtensionInventoryDocumentFields = {
  filter: Schema.Literals(["all", "outdated", "deprecated", "archived", "lifecycle"]),
  count: Schema.Number,
  totalCount: Schema.Number,
  observationDiagnostics: ExtensionInventorySchema.fields.observationDiagnostics,
  managementCounts: Schema.Struct({
    direct: Schema.Number,
    pack: Schema.Number,
    leftover: Schema.Number,
    undeclared: Schema.Number,
    unmanaged: Schema.Number,
  }),
  nativeLocationCounts: Schema.optionalKey(
    Schema.Struct({
      units: Schema.Number,
      physicalLocations: Schema.Number,
      configuredConsumers: Schema.Number,
      unverifiedItems: Schema.Number,
    }),
  ),
  nativeLocations: Schema.optionalKey(Schema.Array(NativeLocationRecordSchema)),
  nativeReaderDeclarations: Schema.optionalKey(Schema.Array(NativeReaderDeclarationSchema)),
} as const;

export const ExtensionInventoryDocumentSchema = Schema.Struct({
  ...ExtensionInventoryDocumentFields,
  items: Schema.Array(ExtensionListItemSchema),
});
export type ExtensionInventoryDocument = typeof ExtensionInventoryDocumentSchema.Type;

const inventoryEnvelope = (
  items: ReadonlyArray<ExtensionListItem>,
  totalCount: number,
  filter: ExtensionInventoryDocument["filter"],
  observationDiagnostics?: ExtensionInventory["observationDiagnostics"],
  nativeLocations?: ReadonlyArray<NativeLocationRecord>,
  nativeReaderDeclarations?: ReadonlyArray<NativeReaderDeclaration>,
) => {
  const managementCounts = { direct: 0, pack: 0, leftover: 0, undeclared: 0, unmanaged: 0 };
  for (const item of items) managementCounts[item.management]++;
  const selectedRefs = new Set(
    items.flatMap((item) =>
      "nativeLocationRefs" in item.inspection ? (item.inspection.nativeLocationRefs ?? []) : [],
    ),
  );
  const native = nativeLocations?.filter((record) => selectedRefs.has(record.id)) ?? [];
  return {
    filter,
    items,
    ...(observationDiagnostics === undefined ? {} : { observationDiagnostics }),
    count: items.length,
    totalCount,
    managementCounts,
    ...(items.some(
      (item) =>
        "nativeLocationRefs" in item.inspection && item.inspection.nativeLocationRefs !== undefined,
    )
      ? {
          nativeLocations: native,
          nativeReaderDeclarations:
            nativeReaderDeclarations?.filter((declaration) =>
              native.some((location) => location.readerDeclarationRef === declaration.id),
            ) ?? [],
          nativeLocationCounts: {
            units: new Set(native.map(nativeUnitKey)).size,
            physicalLocations: new Set(
              native.map((unit) => JSON.stringify([unit.scope, unit.address.path])),
            ).size,
            configuredConsumers: new Set(native.flatMap((unit) => unit.configuredConsumers)).size,
            unverifiedItems: items.filter(
              (item) =>
                item.type !== "pack" &&
                (!("nativeLocationRefs" in item.inspection) ||
                  item.inspection.nativeLocationRefs === undefined),
            ).length,
          },
        }
      : {}),
  };
};

const sourceFor = (
  row: ExtensionInventoryRow,
  node: DesiredExtensionNode | undefined,
  locked: LockEntry | undefined,
): ExtensionListSource => {
  if (node !== undefined) {
    const identity = node.identity;
    switch (identity.authority) {
      case "inline":
        return { kind: "inline" };
      case "workspace":
      case "bundled":
        return {
          kind: identity.authority,
          locator: node.source ?? formatDesiredIdentity(identity),
        };
      case "registry":
        return { kind: "registry", locator: node.source ?? identity.fqn, identity: identity.fqn };
      case "git":
      case "package":
      case "http":
      case "path":
        return { kind: identity.authority, locator: node.source ?? identity.locator };
    }
  }
  if (locked !== undefined) {
    const locator = printSourceParams(lockEntryToSourceParams(locked));
    return locked.source.type === "registry"
      ? {
          kind: "registry",
          locator,
          identity: `${locked.identity.owner}/${extensionTypeToPlural[row.type]}/${locked.identity.name}`,
        }
      : { kind: locked.source.type, locator };
  }
  if (row.management === "undeclared") return { kind: "workspace" };
  if (row.management === "unmanaged") return { kind: "unmanaged" };
  return { kind: "unknown", ...(row.source === undefined ? {} : { locator: row.source }) };
};

export interface InventoryEntry {
  readonly item: ExtensionInventoryRow;
  readonly record: LockEntry | undefined;
}

/** Bind each inventory row to its accepted resolution once, including MCP local names. */
export const inventoryEntries = Effect.fnUntraced(function* (inventory: ExtensionInventory) {
  const lockfile = yield* LockfileReader;
  return yield* Effect.forEach(inventory.items, (item) =>
    lockfile.acceptedEntry(item.type, item.name).pipe(
      Effect.map((accepted): InventoryEntry => ({
        item,
        record: Option.getOrUndefined(accepted),
      })),
    ),
  );
});

export const buildInventoryDocument = Effect.fnUntraced(function* (inventory: ExtensionInventory) {
  return yield* projectInventoryDocument(inventory, yield* inventoryEntries(inventory));
});

/** Project the internal read model explicitly; internal discriminators never reach stdout. */
export const projectInventoryDocument = Effect.fnUntraced(function* (
  inventory: ExtensionInventory,
  selected: ReadonlyArray<InventoryEntry>,
  filter: ExtensionInventoryDocument["filter"] = "all",
) {
  const graph = yield* DesiredStateReader.graph;
  const settings = yield* SettingsReader;
  const location = yield* WorkspaceLocation;
  const path = yield* Path.Path;
  const desired = new Map(graph.nodes.map((node) => [`${node.type}:${node.name}`, node]));
  const nativeLocations = createNativeLocationTable();
  // Count the whole pack even when the inventory selects only some types or assessments.
  const memberCounts = new Map(
    graph.packMembership.map(({ pack, routes, declared }) => [
      pack,
      routes === "dormant"
        ? 0
        : routes === "active" && declared.status === "known"
          ? declared.members.length
          : null,
    ]),
  );
  const items = yield* Effect.forEach(selected, ({ item: row, record: locked }) =>
    Effect.gen(function* () {
      const node = desired.get(`${row.type}:${row.name}`);
      const packOrigins = [
        ...new Set(
          node?.origins.flatMap((origin) => (origin.type === "pack" ? [origin.pack.fqn] : [])),
        ),
      ].sort();
      const fqn =
        node === undefined
          ? locked?.identity.owner === undefined
            ? undefined
            : `${locked.identity.owner}/${extensionTypeToPlural[row.type]}/${locked.identity.name}`
          : Option.getOrUndefined(desiredIdentityFqn(node.identity));
      const owner =
        row.type === "pack"
          ? (locked?.identity.owner ??
            (fqn === undefined ? undefined : parseExtensionFqnParts(fqn)?.owner))
          : undefined;
      const version =
        node?.authority === "inline" || locked === undefined ? undefined : lockEntryVersion(locked);
      const locations = row.nativeLocations ?? row.sharedMcpLocations;
      let inspection: ExtensionListItem["inspection"] =
        row.inspectionState === undefined
          ? {
              state: "not-requested",
              ...(locations === undefined
                ? {}
                : {
                    nativeLocationRefs: nativeLocations.add(locations, "observation"),
                  }),
            }
          : row.inspectionState === "not-applicable"
            ? { state: "not-applicable" }
            : {
                state: row.inspectionState,
                agentOutputStatuses: row.agentOutputStatuses,
                diagnostics: row.inspectionDiagnostics ?? [],
                ...(locations === undefined
                  ? {}
                  : {
                      nativeLocationRefs: nativeLocations.add(locations, "observation"),
                    }),
                ...(row.duplicateDiscoveries === undefined
                  ? {}
                  : { duplicateDiscoveries: row.duplicateDiscoveries }),
              };
      let knowledge: Pick<ExtensionListItem, "sourceRoot" | "instructionEntry"> = {};
      if (row.type === "knowledge") {
        const packageRoot =
          row.paths.length !== 1 || row.paths[0] === undefined
            ? undefined
            : path.resolve(location.baseDir, row.paths[0]);
        const read =
          packageRoot === undefined || row.installed !== true
            ? undefined
            : row.inspectionState === undefined
              ? yield* observeWorkspaceExtensionManifest(packageRoot, "knowledge").pipe(
                  Effect.map(({ manifest }) => ({ manifest, inspection: undefined })),
                  Effect.result,
                )
              : yield* inspectKnowledgeContents(packageRoot);
        const bundle = read?._tag === "Success" ? read.success : undefined;
        if (inspection.state === "complete" || inspection.state === "partial") {
          inspection =
            read?._tag === "Failure"
              ? {
                  ...inspection,
                  state: "partial",
                  diagnostics: [
                    ...inspection.diagnostics,
                    `Knowledge contents could not be inspected: ${String(read.failure)}`,
                  ],
                }
              : {
                  ...inspection,
                  ...(bundle?.inspection === undefined
                    ? {}
                    : {
                        knowledge: bundle.inspection,
                      }),
                };
        }
        const configured = yield* settings.entries("knowledge");
        const workspaceInstructionEntry = configured[row.name]?.instructionEntry;
        const discovery = yield* settings.knowledgeDiscoveryConfig;
        const instructions = yield* settings.instructionsConfig;
        knowledge = {
          ...(packageRoot === undefined ? {} : { sourceRoot: path.join(packageRoot, "src") }),
          ...(node === undefined || (row.enabled !== false && bundle === undefined)
            ? {}
            : {
                instructionEntry: resolveKnowledgeInstructionEntry({
                  bundleEnabled: row.enabled !== false,
                  instructionFilesEnabled:
                    Option.isSome(instructions) && instructions.value !== false,
                  instructionFilesUndecided: Option.isNone(instructions),
                  knowledgeInstructionsEnabled: discovery.instructions,
                  ...(workspaceInstructionEntry === undefined ? {} : { workspaceInstructionEntry }),
                  ...(bundle?.manifest.instructionEntry === undefined
                    ? {}
                    : { manifestInstructionEntry: bundle.manifest.instructionEntry }),
                }),
              }),
        };
      }
      const core = {
        name: row.name,
        scope: row.scope,
        ...(fqn === undefined ? {} : { fqn }),
        management: row.management,
        ...(packOrigins.length === 0 ? {} : { packOrigins }),
        ...(row.type === "pack"
          ? { activeMemberCount: fqn === undefined ? null : (memberCounts.get(fqn) ?? null) }
          : {}),
        enabled: row.enabled,
        ...(version === undefined ? {} : { version }),
        agents: {
          configured: row.configuredAgents,
          observed: row.observedAgents,
        },
        inspection,
        ...knowledge,
        ...(row.observationDiagnostics === undefined
          ? {}
          : { observationDiagnostics: row.observationDiagnostics }),
        ...(row.type === "hook" || row.type === "rule" ? { locked: locked !== undefined } : {}),
        ...(owner === undefined ? {} : { owner }),
      };
      const source = sourceFor(row, node, locked);
      if (source.kind === "inline") {
        return {
          ...core,
          type: "mcp-server",
          localName: row.name,
          management: "direct",
          source,
          configurationPresent: row.installed,
        } satisfies ExtensionListItem;
      }
      const extension = { ...core, source, installed: row.installed };
      if (row.type !== "mcp-server")
        return { ...extension, type: row.type } satisfies ExtensionListItem;
      return {
        ...extension,
        type: row.type,
        localName: row.name,
        resolution:
          locked !== undefined && isRegistryLockEntry(locked)
            ? {
                kind: "registry",
                version: locked.resolved.version,
                integrity: locked.resolved.integrity,
              }
            : null,
      } satisfies ExtensionListItem;
    }),
  );
  return inventoryEnvelope(
    items,
    inventory.items.length,
    filter,
    inventory.observationDiagnostics,
    nativeLocations.records(),
    nativeLocations.readerDeclarations(),
  ) satisfies ExtensionInventoryDocument;
});
