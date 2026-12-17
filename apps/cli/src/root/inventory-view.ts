import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";

import {
  ABSENT,
  conditionDoc,
  type FormatLine,
  type Span,
  agentOutcome,
  count,
  list,
  type Text,
  type Tint,
  type ViewColumn,
} from "../screen/index.js";
import type {
  ExtensionInventoryDocument,
  McpServerListQueryResultSchema,
} from "@agentxm/workspace-features/inspection";
import { agentDisplayName } from "../operation-view.js";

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

export const extensionTypeSpan = (type: InstallableExtensionType, text: string): Span => ({
  text,
  tint: extensionTypeTints[type],
});

export const extensionTypeHeading = (type: InstallableExtensionType, text: string): Span => ({
  ...extensionTypeSpan(type, text),
  bold: true,
});

export type InventoryItem = ExtensionInventoryDocument["items"][number] &
  Partial<Pick<(typeof McpServerListQueryResultSchema.Type.items)[number], "transport">>;

export const inventoryAgentNames = (ids: ReadonlyArray<string>) =>
  list([...new Set(ids)].map(agentDisplayName)) || ABSENT;

interface Row {
  readonly item: InventoryItem;
}

const outcomes = ({ item }: Row) =>
  "agentOutcomes" in item.inspection ? item.inspection.agentOutcomes : [];

/** Supplement shared facts with the details that distinguish each type. */
export const inventoryDetails = (
  type: InstallableExtensionType,
  items: ReadonlyArray<InventoryItem>,
  native: ExtensionInventoryDocument["nativeLocations"],
  verbose: boolean,
): ReadonlyArray<ViewColumn<Row>> => {
  const columns: ViewColumn<Row>[] = [];
  if (type === "knowledge") {
    if (items.some((item) => item.instructionEntry !== undefined)) {
      const instructionEntry = ({ item }: Row) => {
        const entry = item.instructionEntry;
        return entry === undefined
          ? ABSENT
          : entry.included
            ? "included"
            : `excluded (${entry.reason.replaceAll("-", " ")})`;
      };
      columns.push({
        header: "Instruction entry",
        value: instructionEntry,
        whenUniform: (row) => `Instruction entries ${instructionEntry(row)}`,
      });
    }
    if (verbose && items.some((item) => item.sourceRoot !== undefined))
      columns.push({ header: "Source root", value: ({ item }) => item.sourceRoot ?? ABSENT });
  }
  if (items.some((item) => item.locked !== undefined))
    columns.push({
      header: "Locked",
      priority: "optional",
      value: ({ item }) => (item.locked === undefined ? ABSENT : item.locked ? "yes" : "no"),
      whenUniform: ({ item }) => (item.locked ? "All locked" : "None locked"),
    });
  if (items.some((item) => outcomes({ item }).length > 0)) {
    const agentOutcomes = (row: Row) =>
      outcomes(row)
        .map(({ agentId, outcome }) => `${agentDisplayName(agentId)}: ${agentOutcome(outcome)}`)
        .join(", ") || ABSENT;
    columns.push({
      header: "Agent outcomes",
      priority: "required",
      value: agentOutcomes,
      whenUniform: agentOutcomes,
    });
    if (type === "hook") {
      columns.push(
        {
          header: "Native implementation",
          value: (row) =>
            outcomes(row)
              .map(
                ({ agentId, hook, reason }) =>
                  `${agentDisplayName(agentId)}: ${hook?.implementationId ?? reason}`,
              )
              .join("; ") || ABSENT,
        },
        {
          header: "Verification",
          value: (row) =>
            outcomes(row)
              .map(
                ({ agentId, hook }) =>
                  `${agentDisplayName(agentId)}: fixtures ${hook?.fixtureEvidence.state ?? "not evaluated"}, native invocation ${hook?.nativeInvocation ?? "not observed"}`,
              )
              .join("; ") || ABSENT,
        },
      );
    }
  }
  if (type === "mcp-server") {
    if (items.some((item) => item.transport !== undefined)) {
      const detected = ({ item }: Row) =>
        item.transport === "config" ? "native config" : "inventory";
      columns.push({
        header: "Detected via",
        value: detected,
        whenUniform: (row) => `Detected via ${detected(row)}`,
      });
    }
    const projection = ({ item }: Row) =>
      item.inspection.state === "not-requested"
        ? "not checked"
        : item.inspection.state.replaceAll("-", " ");
    columns.push({
      header: "Projection",
      value: projection,
      whenUniform: (row) => `Projection ${projection(row)}`,
    });
    if (native?.length) {
      const locations = new Map(native.map((unit) => [unit.id, unit]));
      const readers = ({ item }: Row) =>
        item.inspection.nativeLocationRefs
          ?.flatMap((ref) => {
            const unit = locations.get(ref);
            return unit === undefined
              ? []
              : [
                  `${unit.address.path} (${unit.configuredConsumers.length > 0 ? inventoryAgentNames(unit.configuredConsumers) : "no configured readers"})`,
                ];
          })
          .join(", ") || ABSENT;
      columns.push({
        header: "Shared files and configured readers",
        priority: "required",
        value: readers,
        whenUniform: (row) => `Shared files and configured readers include ${readers(row)}`,
      });
    }
  }
  return columns;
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
