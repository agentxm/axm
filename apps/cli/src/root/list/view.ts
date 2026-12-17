import * as Arr from "effect/Array";
import {
  extensionTypePluralLabels,
  extensionTypeToPlural,
} from "@agentxm/extension-model/unstable/extensions";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import type {
  ExtensionListDocument,
  ExtensionListFilter,
} from "@agentxm/workspace-features/inspection";
import {
  formatDeprecationWarning,
  publicRecoveryValue,
  recoveryPositional,
  recoveryOption,
  type FailureSuggestedAction,
} from "@agentxm/workspace-kernel/operations";

import {
  ABSENT,
  PROSE_SEPARATOR,
  emphatic,
  list,
  count,
  day,
  inventoryDoc,
  type FormatLine,
  type Lines,
  type EmptyResult,
  type Span,
  type Text,
  type ViewColumn,
} from "../../screen/index.js";
import { agentDisplayName } from "../../operation-view.js";
import { extensionTypeHeading } from "../inventory-view.js";

type ListItem = ExtensionListDocument["items"][number];

const itemRef = (item: ListItem) => item.fqn ?? `${extensionTypeToPlural[item.type]}/${item.name}`;

interface ListTableRow {
  readonly extension: Text;
  readonly type: InstallableExtensionType;
  readonly management: ListItem["management"];
  readonly installed: boolean | null;
  readonly enabled: boolean | null;
  readonly version: string;
  readonly source: string;
  readonly state: ListItem["assessment"]["state"];
  readonly lifecycle: string;
  readonly guidance: string;
  readonly configuredAgents: string;
  readonly observedAgents: string;
  readonly observedCount: number;
}

/** What `axm lint` reports on: an installation desired state no longer reaches, or one that is missing. */
const lintExplains = (row: Pick<ListTableRow, "management" | "installed">): boolean =>
  row.management === "leftover" || !row.installed;

const needsAttention = (row: ListTableRow): boolean =>
  lintExplains(row) || row.state === "deprecated" || row.state === "archived";

const attention = (value: string, flagged: boolean): Text =>
  flagged ? [{ text: value, tone: "warn" }] : value;

const managementLabels: Readonly<Record<ListItem["management"], string>> = {
  configured: "direct",
  implicit: "via pack",
  leftover: "leftover",
  undeclared: "not added",
  unmanaged: "unmanaged",
};

const statusText = (row: ListTableRow): Text => {
  const parts: Span[] = [];
  if (row.management === "leftover") parts.push({ text: "unexpected", tone: "warn" });
  if (row.installed === false) parts.push({ text: "missing", tone: "warn" });
  if (row.installed === null) parts.push({ text: "unknown", tone: "warn" });
  if (row.enabled === false) parts.push({ text: "disabled", tone: "dim" });
  return parts.flatMap((part, index) => (index === 0 ? [part] : [{ text: PROSE_SEPARATOR }, part]));
};

const extensionText = (item: ListItem): Text => {
  const ref = itemRef(item);
  const split = ref.lastIndexOf("/") + 1;
  return split === 0
    ? ref
    : [{ text: ref.slice(0, split), tone: "dim" }, { text: ref.slice(split) }];
};

const agentNames = (ids: ReadonlyArray<string>) =>
  list([...new Set(ids)].map(agentDisplayName)) || ABSENT;

const observedFact = (row: ListTableRow, verbose: boolean) => {
  if (row.observedCount === 0) return undefined;
  return verbose || row.observedCount <= 5
    ? `Observed in ${row.observedAgents}`
    : `Observed in ${count(row.observedCount, "agent")} (names with --verbose)`;
};

const extensionListColumns = (verbose: boolean) =>
  [
    {
      header: "Extension",
      role: "name",
      priority: "required",
      value: (row: ListTableRow) => row.extension,
    },
    {
      header: "Management",
      priority: "required",
      value: (row: ListTableRow): Text => [{ text: managementLabels[row.management], tone: "dim" }],
    },
    { header: "Version", priority: "required", value: (row: ListTableRow) => row.version },
    {
      header: "Source",
      priority: "optional",
      value: (row: ListTableRow): Text => [{ text: row.source, tone: "dim" }],
    },
    { header: "Status", priority: "required", value: statusText },
    {
      header: "Configured agents",
      priority: "optional",
      value: (row: ListTableRow) => row.configuredAgents,
      whenUniform: (row: ListTableRow) =>
        row.configuredAgents === ABSENT
          ? "No agents configured"
          : `Configured for ${row.configuredAgents}`,
    },
    {
      header: "Observed agents",
      priority: "optional",
      value: (row: ListTableRow) => row.observedAgents,
      whenUniform: (row: ListTableRow) => observedFact(row, verbose),
    },
    {
      header: "Assessment",
      priority: "required",
      value: (row: ListTableRow) =>
        attention(
          row.state === "not-checked"
            ? "not checked"
            : row.state === "not-applicable"
              ? "not applicable"
              : row.state === "available"
                ? "update available"
                : row.state === "changed"
                  ? "source changed"
                  : row.lifecycle || row.state,
          row.state === "deprecated" || row.state === "archived",
        ),
    },
    { header: "Guidance", priority: "optional", value: (row: ListTableRow) => row.guidance },
  ] satisfies ReadonlyArray<ViewColumn<ListTableRow>>;

const guidanceFor = (item: ListItem): string => {
  if (item.assessment.state === "unknown")
    return item.assessment.reason ?? "Assessment evidence is unavailable";
  const deprecation = item.assessment.deprecation;
  const archival = item.assessment.archival;
  return (
    [
      ...(archival === undefined
        ? []
        : [
            `Archived on ${day(archival.archivedAt)}${archival.message === undefined ? "" : `: ${archival.message}`}`,
          ]),
      ...(deprecation === undefined ? [] : [formatDeprecationWarning(itemRef(item), deprecation)]),
    ].join("; ") || ABSENT
  );
};

/** A registry locator's leading source name, as in `company:@acme/skills/review@^1.0.0`. */
const REGISTRY_SOURCE_NAME = /^([A-Za-z0-9][\w.-]*):(?!\/\/)/u;

/**
 * Where a row comes from, as short as tells sources apart: the Extension
 * column already names a registry extension, so its source names only the
 * registry it was acquired through.
 */
const sourceText = (source: ListItem["source"]): string => {
  switch (source.kind) {
    case "registry":
      return REGISTRY_SOURCE_NAME.exec(source.locator)?.[1] ?? source.kind;
    case "git":
    case "http":
    case "path":
      return source.locator;
    case "workspace":
    case "bundled":
    case "inline":
    case "unmanaged":
    case "unknown":
      return source.kind;
  }
};

const toRow = (item: ListItem): ListTableRow => ({
  extension: extensionText(item),
  type: item.type,
  management: item.management,
  installed: item.installed,
  enabled: item.enabled,
  version: item.version ?? ABSENT,
  source: sourceText(item.source),
  state: item.assessment.state,
  lifecycle: [
    ...(item.assessment.deprecation === undefined ? [] : ["deprecated"]),
    ...(item.assessment.archival === undefined ? [] : ["archived"]),
  ].join(", "),
  guidance: guidanceFor(item),
  configuredAgents: agentNames(item.agents.configured),
  observedAgents: agentNames(item.agents.observed),
  observedCount: new Set(item.agents.observed).size,
});

const inventorySummary = (rows: ReadonlyArray<ListTableRow>): ReadonlyArray<Text> => {
  const flagged = rows.filter(needsAttention).length;
  const enabled = rows.filter((row) => row.enabled === true).length;
  return [
    emphatic(count(rows.length, "extension")),
    flagged > 0
      ? attention(`${String(flagged)} ${flagged === 1 ? "needs" : "need"} attention`, true)
      : enabled === rows.length
        ? "All enabled"
        : `${String(enabled)} enabled`,
  ];
};

/** Inspect a specific affected source when there is one. */
const listNext = (items: ReadonlyArray<ListItem>): ReadonlyArray<FailureSuggestedAction> => {
  const item = items.find(lintExplains);
  const scope =
    item?.scope === "user" ? [recoveryOption("--scope", publicRecoveryValue("user"))] : [];
  if (item === undefined) return [];
  return [
    { description: "Diagnose local issues", invocation: { command: ["lint"], arguments: scope } },
    {
      description: "Inspect the affected source",
      invocation: {
        command: ["show"],
        arguments: [
          ...scope,
          ...(item.fqn === undefined
            ? [recoveryOption("--type", publicRecoveryValue(item.type))]
            : []),
          recoveryPositional(publicRecoveryValue(item.fqn ?? item.name)),
        ],
      },
    },
  ];
};

/** Where an inventory with nothing in it stands, which decides what it says next. */
export type EmptyInventory = "no-workspace" | "empty-project" | "empty-user";

/** An empty inventory says what is true, then the one command that moves on. */
export const emptyInventory = (state: EmptyInventory): EmptyResult => {
  switch (state) {
    case "no-workspace":
      return {
        statement: "No AXM workspace in this project",
        next: [
          {
            description: "Initialize this project",
            invocation: { command: ["init"], arguments: [] },
          },
        ],
      };
    case "empty-project":
      return {
        statement: "No extensions installed in this project",
        next: [{ description: "Find recommended extensions", cmd: "axm discover" }],
      };
    case "empty-user":
      return { statement: "No extensions installed for this user" };
  }
};

/** A filtered empty state distinguishes no matches from incomplete assessment. */
const emptyFilteredInventory = (
  filter: Exclude<ExtensionListFilter, "all">,
  coverage: ExtensionListDocument["coverage"] | undefined,
): EmptyResult => ({
  statement: `No ${filter === "lifecycle" ? "deprecated or archived" : filter} extensions found`,
  facts: [
    coverage !== undefined && coverage.unknown > 0
      ? `${String(coverage.unknown)} could not be assessed`
      : undefined,
  ],
});

/**
 * A single grid keeps columns aligned across type groups. Shared observations
 * can cover dozens of agents, so state them once per group when possible.
 */
export const listDoc = (options: {
  readonly items: ReadonlyArray<ListItem>;
  readonly filter: ExtensionListFilter;
  readonly verbose?: boolean;
  /** How much of the inventory a filtered listing could assess. */
  readonly coverage?: ExtensionListDocument["coverage"];
  readonly emptyState?: EmptyInventory;
  /** Conditions about the inventory, such as observations it could not make. */
  readonly conditions?: ReadonlyArray<FormatLine>;
}): Lines => {
  const groups = Object.values(Arr.groupBy(options.items.map(toRow), (row) => row.type));
  const rows = groups.flat();
  const verbose = options.verbose === true;
  const groupObservations =
    groups.length > 1 &&
    rows.some((row) => row.observedAgents !== rows[0]?.observedAgents) &&
    groups.every((group) => group.every((row) => row.observedAgents === group[0].observedAgents));
  const headings = new Map<ListTableRow, Text>();
  for (const group of groups) {
    const first = group[0];
    const label = extensionTypePluralLabels[extensionTypeToPlural[first.type]];
    const title = extensionTypeHeading(first.type, `${label} (${String(group.length)})`);
    const observed = groupObservations ? observedFact(first, verbose) : undefined;
    headings.set(
      first,
      observed === undefined ? [title] : [title, { text: `\n${observed}`, tone: "dim" }],
    );
  }
  const coverage = options.coverage;
  const empty =
    options.filter === "all"
      ? emptyInventory(options.emptyState ?? "empty-project")
      : emptyFilteredInventory(options.filter, coverage);
  return inventoryDoc({
    rows,
    groupHeading: (row) => headings.get(row),
    hiddenHint: "Show with --verbose",
    columns: extensionListColumns(verbose)
      .filter(({ header }) => {
        if (header === "Observed agents" && groupObservations) return false;
        if (header === "Status") return rows.some((row) => statusText(row).length > 0);
        if (header === "Assessment" || header === "Guidance") return options.filter !== "all";
        return true;
      })
      .map((column) => (verbose ? { ...column, priority: "required" as const } : column)),
    summary:
      coverage === undefined
        ? inventorySummary(rows)
        : [
            count(
              rows.filter((row) => row.state !== "unknown").length,
              `${options.filter === "lifecycle" ? "deprecated or archived" : options.filter} extension`,
            ),
            `checked ${String(coverage.checked)}/${String(coverage.eligible)}`,
            `${String(coverage.unknown)} unknown`,
            `${String(coverage.notApplicable)} not applicable`,
          ],
    mark: (row) => (needsAttention(row) ? "warn" : undefined),
    ...(options.conditions === undefined ? {} : { conditions: options.conditions }),
    next: coverage === undefined ? listNext(options.items) : [],
    empty,
  });
};
