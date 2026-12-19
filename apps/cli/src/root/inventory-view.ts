import {
  isInstallableExtensionType,
  type InstallableExtensionType,
} from "@agentxm/extension-model/unstable/extensions/installable-types";

import {
  ABSENT,
  conditionDoc,
  extensionHeading,
  type FormatLine,
  type Span,
  count,
  list,
  type ViewColumn,
} from "../screen/index.js";
import type { AgentOutputStatus } from "@agentxm/workspace-kernel/operations";
import type { ExtensionInventoryDocument } from "@agentxm/workspace-features/inspection";
import { agentDisplayName } from "../operation-view.js";

/** Preserve the whole subject when a detail heading doubles as a copyable reference. */
export const extensionTitle = (type: string | undefined, ref: string): ReadonlyArray<Span> => [
  isInstallableExtensionType(type)
    ? { ...extensionHeading(type, ref), copyable: true }
    : { text: ref, bold: true, copyable: true },
];

export type InventoryItem = ExtensionInventoryDocument["items"][number];

/** Count local connections once per name, even when several names share a package. */
export const inventoryCounts = (
  subjects: ReadonlyArray<{ readonly type: string; readonly name: string }>,
  inline: ReadonlySet<string>,
): ReadonlyArray<string> => {
  const connections = subjects.filter((subject) => subject.type === "mcp-server");
  const extensions = subjects.length - connections.length;
  const configuredInline = connections.filter(({ name }) => inline.has(name)).length;
  return [
    ...(extensions > 0 || connections.length === 0 ? [count(extensions, "extension")] : []),
    ...(connections.length > 0
      ? [
          count(
            connections.length,
            configuredInline === connections.length ? "inline MCP connection" : "MCP connection",
          ),
        ]
      : []),
  ];
};

export const inventoryAgentNames = (ids: ReadonlyArray<string>) =>
  list(ids.map(agentDisplayName)) || ABSENT;

/** Inspection reports the current files, without implying an update or a runtime check. */
export const inventoryAgentOutputStatus: Readonly<Record<AgentOutputStatus["outcome"], string>> = {
  projected: "planned",
  current: "current",
  "not-applicable": "not applicable",
  unsupported: "unsupported",
  blocked: "blocked",
  failed: "needs attention",
};

interface Row {
  readonly item: InventoryItem;
}

const outcomes = ({ item }: Row) =>
  "agentOutputStatuses" in item.inspection ? item.inspection.agentOutputStatuses : [];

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
    const agentOutputStatuses = (row: Row) =>
      outcomes(row)
        .map(
          ({ agentId, outcome }) =>
            `${agentDisplayName(agentId)}: ${inventoryAgentOutputStatus[outcome]}`,
        )
        .join(", ") || ABSENT;
    columns.push({
      header: "Agent output",
      priority: "required",
      value: agentOutputStatuses,
      whenUniform: agentOutputStatuses,
    });
    if (type === "hook") {
      columns.push(
        {
          header: "Hook implementation",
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
    const configurationCheck = ({ item }: Row) => {
      switch (item.inspection.state) {
        case "not-requested":
          return "not checked";
        case "not-applicable":
          return "not applicable";
        case "complete":
          return "checked";
        case "partial":
          return "partially checked";
      }
    };
    columns.push({
      header: "Agent configuration",
      value: configurationCheck,
      whenUniform: (row) => `Agent configuration ${configurationCheck(row)}`,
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
                  `${unit.address.path} (${unit.configuredConsumers.length > 0 ? inventoryAgentNames(unit.configuredConsumers) : "no configured agents"})`,
                ];
          })
          .join(", ") || ABSENT;
      columns.push({
        header: "Shared files and configured agents",
        priority: "required",
        value: readers,
        whenUniform: (row) => `Shared files and configured agents include ${readers(row)}`,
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
      title: `${count(observed, label)} found, ${issue}`,
      body: messages,
    }),
  ];
};
