import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";

import {
  ABSENT,
  conditionDoc,
  type FormatLine,
  type Span,
  agentOutcome,
  count,
  type Text,
  type Tint,
  type ViewColumn,
} from "../screen/index.js";
import type {
  ExtensionInventoryDocument,
  SourcedListRow,
} from "@agentxm/workspace-features/inspection";
import type { ConfiguredAgentOutcome } from "@agentxm/workspace-kernel/operations";
import type { ExtensionInventoryLifecycle } from "@agentxm/workspace-kernel/workspace-state";

/**
 * Each extension type's tint, so a reader tells types apart down an inventory
 * column. Terminals offer few standard colours, so a container shares one with
 * the type it most often holds.
 */
const extensionTypeTints: Readonly<Record<InstallableExtensionType, Tint>> = {
  skill: "green",
  subagent: "magenta",
  pack: "magenta",
  "mcp-server": "blue",
  knowledge: "blue",
  rule: "yellow",
  hook: "cyan",
};

const isInstallableExtensionType = (type: string): type is InstallableExtensionType =>
  Object.hasOwn(extensionTypeTints, type);

/** An extension type in its tint; a type this CLI does not know stays plain. */
export const extensionTypeText = (type: string): Text =>
  isInstallableExtensionType(type) ? [{ text: type, tint: extensionTypeTints[type] }] : type;

export const extensionTypeHeading = (type: InstallableExtensionType, text: string): Span => ({
  text,
  tint: extensionTypeTints[type],
  bold: true,
});

/** Facts every inventory row carries, whatever its extension type. */
interface InventoryRowFacts {
  readonly lifecycle: ExtensionInventoryLifecycle;
  readonly enabled: boolean | null;
}

export const inventoryLifecycle = (row: Pick<InventoryRowFacts, "lifecycle">): string => {
  switch (row.lifecycle) {
    case "configured":
      return "managed by this workspace";
    case "implicit":
      return "included by a pack";
    case "leftover":
      return "installed but no longer selected";
    case "undeclared":
      return "authored here but not added";
    case "unmanaged":
      return "outside AXM";
  }
};

export const inventoryActivation = (row: InventoryRowFacts): string =>
  row.enabled === null ? ABSENT : row.enabled ? "enabled" : "disabled";

const inventoryAgentOutcomes = (outcomes: ReadonlyArray<ConfiguredAgentOutcome>): string =>
  outcomes.length === 0
    ? "none"
    : outcomes.map(({ agentId, outcome }) => `${agentId}: ${agentOutcome(outcome)}`).join(", ");

export const agentOutcomesColumn: ViewColumn<{
  readonly agentOutcomes: ReadonlyArray<ConfiguredAgentOutcome>;
}> = {
  header: "Agent outcomes",
  priority: "required",
  value: (row) => inventoryAgentOutcomes(row.agentOutcomes),
  whenUniform: (row) =>
    row.agentOutcomes.length === 0 ? undefined : inventoryAgentOutcomes(row.agentOutcomes),
};

/** Shared sourced-row presentation for Hooks and Rules. */
export const sourcedListColumns = [
  { header: "Name", role: "name", priority: "required", value: (row: SourcedListRow) => row.name },
  {
    header: "Management",
    priority: "required",
    value: (row: SourcedListRow) => inventoryLifecycle(row),
  },
  {
    header: "Activation",
    priority: "required",
    value: (row: SourcedListRow) => inventoryActivation(row),
  },
  { header: "Source", value: (row: SourcedListRow) => row.source },
  {
    header: "Locked",
    priority: "optional",
    value: (row: SourcedListRow) => (row.locked ? "yes" : "no"),
  },
  agentOutcomesColumn,
] satisfies ReadonlyArray<ViewColumn<SourcedListRow>>;

type InventoryCounts = Pick<
  ExtensionInventoryDocument,
  "count" | "managementCounts" | "nativeLocationCounts"
> & {
  readonly items: ReadonlyArray<{ readonly installed: boolean | null }>;
};

export const inventorySummary = (
  inventory: InventoryCounts,
  label: string,
): ReadonlyArray<string> => {
  const native = inventory.nativeLocationCounts;
  const parts = [
    ...(native === undefined
      ? []
      : [
          count(native.units, "native unit"),
          count(native.physicalLocations, "physical location"),
          count(native.configuredConsumers, "configured consumer"),
          ...(native.unverifiedExtensions === 0
            ? []
            : [`${native.unverifiedExtensions} extensions have unverified native locations`]),
        ]),
    inventory.managementCounts.configured === 0
      ? undefined
      : `${String(inventory.managementCounts.configured)} managed by this workspace`,
    inventory.managementCounts.implicit === 0
      ? undefined
      : `${String(inventory.managementCounts.implicit)} included by packs`,
    inventory.items.filter((item) => item.installed).length === 0
      ? undefined
      : `${String(inventory.items.filter((item) => item.installed).length)} installed`,
    inventory.managementCounts.leftover === 0
      ? undefined
      : `${String(inventory.managementCounts.leftover)} installed but no longer selected`,
    inventory.managementCounts.undeclared === 0
      ? undefined
      : `${String(inventory.managementCounts.undeclared)} authored here but not added`,
    inventory.managementCounts.unmanaged === 0
      ? undefined
      : `${String(inventory.managementCounts.unmanaged)} found outside AXM`,
  ].filter((part): part is string => part !== undefined);
  return [count(inventory.count, label), ...parts];
};

/** A partial read qualifies the count before anyone relies on it. */
export const inventoryDiagnosticsDoc = (
  inventory: Pick<ExtensionInventoryDocument, "observationDiagnostics" | "items">,
  label = "extension",
  observed = inventory.items.length,
): ReadonlyArray<FormatLine> => {
  const warnings = (inventory.observationDiagnostics ?? []).filter(
    (warning) => warning.code !== "scanner-config",
  );
  const messages = [
    ...new Set([
      ...warnings.map((warning) =>
        warning.path === undefined ? warning.message : `${warning.path}: ${warning.message}`,
      ),
      ...inventory.items.flatMap((item) =>
        "diagnostics" in item.inspection
          ? item.inspection.diagnostics.map((message) => `${item.name}: ${message}`)
          : [],
      ),
    ]),
  ];
  if (messages.length === 0) return [];
  const unreadable = new Set(
    warnings.flatMap((warning) =>
      warning.code === "unreadable" && warning.path !== undefined ? [warning.path] : [],
    ),
  );
  const issue =
    unreadable.size > 0 ? `${count(unreadable.size, "file")} unreadable` : "inspection incomplete";
  return [
    conditionDoc({
      tone: "warn",
      title: `${count(observed, label)} observed, ${issue}`,
      body: messages,
    }),
  ];
};
