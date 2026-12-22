import * as Arr from "effect/Array";
import * as Option from "effect/Option";
import * as Result from "effect/Result";
import { parseForgeCoordinate } from "@agentxm/extension-model/unstable/sources/forge-grammar";
import { OFFICIAL_AXM_SKILL } from "@agentxm/extension-model/unstable/official-axm-skill";
import { restoreBundledAxmSkill } from "@agentxm/workspace-kernel/resolution";
import {
  parseExtensionFqnParts,
  extensionTypePluralLabels,
  extensionTypeToPlural,
} from "@agentxm/extension-model/unstable/extensions";
import type { InstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import type {
  ExtensionListDocument,
  ExtensionInventoryDocument,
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
  extensionHeading,
  extensionName,
  list,
  count,
  day,
  moment,
  inventoryDoc,
  type FormatLine,
  type Lines,
  type EmptyResult,
  type Span,
  type Text,
  type ViewColumn,
} from "../../screen/index.js";
import { extensionTypePresentation } from "../extension-type-presentation.js";
import {
  extensionTitle,
  inventoryAgentNames,
  inventoryCounts,
  inventoryDetails,
  type InventoryItem,
} from "../inventory-view.js";

type Assessment = ExtensionListDocument["items"][number]["assessment"];
type ListItem = InventoryItem & { readonly assessment?: Assessment };

/** Multiple MCP connections can share a published identity. Address each by its local name. */
const selectionFqn = (item: ListItem) => (item.type === "mcp-server" ? undefined : item.fqn);

const itemRef = (item: ListItem) =>
  selectionFqn(item) ?? `${extensionTypeToPlural[item.type]}/${item.name}`;

interface ListTableRow {
  readonly item: ListItem;
  readonly extension: Text;
  readonly managedBy: string;
  readonly packs: ReadonlyArray<string>;
  readonly type: InstallableExtensionType;
  readonly management: ListItem["management"];
  readonly present: boolean | null;
  readonly enabled: boolean | null;
  readonly version: string;
  readonly source: string;
  readonly state: Assessment["state"];
  readonly lifecycle: string;
  readonly guidance: string;
  readonly configuredAgents: string;
  readonly observedAgents: string;
  readonly observedCount: number;
}

const presence = (item: ListItem) =>
  "configurationPresent" in item ? item.configurationPresent : item.installed;

/** Disabled inline connections can legitimately have no native entry. */
const missing = (item: ListItem) =>
  presence(item) === false && (!("configurationPresent" in item) || item.enabled === true);

const lintExplains = (item: ListItem): boolean => item.management === "leftover" || missing(item);

const needsAttention = (row: ListTableRow): boolean =>
  lintExplains(row.item) || row.state === "deprecated" || row.state === "archived";

const attention = (value: string, flagged: boolean): Text =>
  flagged ? [{ text: value, tone: "warn" }] : value;

const managementLabels: Readonly<Record<ListItem["management"], string>> = {
  direct: "direct",
  pack: "via pack",
  leftover: "leftover",
  undeclared: "not added",
  unmanaged: "unmanaged",
};

/** Short names are enough unless two publishers contribute packs with the same name. */
const packLabels = (items: ReadonlyArray<ListItem>) => {
  const identities = new Set(
    items.flatMap((item) => (item.type === "pack" ? [itemRef(item)] : (item.packOrigins ?? []))),
  );
  const packs = [...identities].flatMap((ref) => {
    const pack = parseExtensionFqnParts(ref);
    return pack === undefined ? [] : [{ ref, ...pack }];
  });
  const labels = new Map<string, string>();
  for (const group of Object.values(Arr.groupBy(packs, (pack) => pack.name))) {
    for (const { ref, name, owner } of group) {
      labels.set(ref, group.length === 1 ? name : `${owner}/${name}`);
    }
  }
  return labels;
};

const managementText = (
  item: ListItem,
  labels: ReadonlyMap<string, string>,
  verbose: boolean,
): string => {
  const packs = item.packOrigins ?? [];
  const label = managementLabels[item.management];
  const size = item.activeMemberCount;
  if (size !== undefined) {
    const members = size === null ? "members unknown" : count(size, "member");
    return `${label} (${members})`;
  }
  if (packs.length === 0) return label;
  const visible = verbose ? packs : packs.slice(0, 1);
  const names = visible.map((ref) => labels.get(ref) ?? ref);
  const via = item.management === "pack" ? "via" : `${label} +`;
  const more = visible.length < packs.length ? ` +${String(packs.length - 1)}` : "";
  return `${via} ${names.join(PROSE_SEPARATOR)}${more}`;
};

const statusText = (row: ListTableRow): Text => {
  const parts: Span[] = [];
  if (row.management === "leftover") parts.push({ text: "unexpected", tone: "warn" });
  if (missing(row.item)) parts.push({ text: "missing", tone: "warn" });
  if (row.present === null) parts.push({ text: "unknown", tone: "warn" });
  if (row.enabled === false) parts.push({ text: "disabled" });
  return parts.flatMap((part, index) => (index === 0 ? [part] : [{ text: PROSE_SEPARATOR }, part]));
};

const MAX_AGENT_NAMES = 5;

const observedFact = (row: ListTableRow, verbose: boolean) => {
  if (row.observedCount === 0) return undefined;
  return verbose || row.observedCount <= MAX_AGENT_NAMES
    ? `Found in ${row.observedAgents}`
    : `Found in ${count(row.observedCount, "agent")} (names with --verbose)`;
};

const assessmentText = (row: ListTableRow): string => {
  const assessment = row.item.assessment;
  if (assessment === undefined) return "not checked";
  switch (assessment.state) {
    case "not-checked":
      return "not checked";
    case "not-applicable":
      return "not applicable";
    case "held":
      return `${assessment.holdback.version} held until ${moment(assessment.holdback.eligibleAt)}`;
    case "available": {
      const available = `${assessment.selectedVersion} available`;
      if (assessment.holdback !== undefined)
        return `${available}, ${assessment.holdback.version} held until ${moment(assessment.holdback.eligibleAt)}`;
      return assessment.exception === undefined
        ? available
        : `${available} by ${assessment.exception.exceptionScope} exception`;
    }
    case "changed":
      return "source changed";
    default:
      return row.lifecycle || assessment.state;
  }
};

const extensionListColumns = (
  verbose: boolean,
  type: InstallableExtensionType | undefined,
  compactObservations: boolean,
  includesConnections: boolean,
) => {
  const mcp = type === "mcp-server";
  const version: ViewColumn<ListTableRow> = {
    header: "Version",
    priority: "required",
    value: (row) => row.version,
  };
  const source: ViewColumn<ListTableRow> = {
    header: "Source",
    priority: mcp ? "required" : "optional",
    value: (row): Text => [{ text: row.source, tone: "dim" }],
  };
  return [
    {
      header: mcp ? "Local name" : includesConnections ? "Item" : "Extension",
      role: "name",
      priority: "required",
      value: (row: ListTableRow) => (mcp ? row.item.name : row.extension),
    },
    {
      header: "Management",
      priority: "required",
      value: (row: ListTableRow): Text => [{ text: row.managedBy, tone: "dim" }],
    },
    ...(mcp ? [source, version] : [version, source]),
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
      header: mcp ? "Found directly in" : "Found in",
      priority: "optional",
      value: (row: ListTableRow) =>
        compactObservations && row.observedCount > MAX_AGENT_NAMES
          ? count(row.observedCount, "agent")
          : row.observedAgents,
      // Equal counts can represent different sets of agents.
      ...(compactObservations
        ? {}
        : { whenUniform: (row: ListTableRow) => observedFact(row, verbose) }),
    },
    {
      header: "Assessment",
      priority: "required",
      value: (row: ListTableRow) =>
        attention(assessmentText(row), row.state === "deprecated" || row.state === "archived"),
    },
    { header: "Guidance", priority: "optional", value: (row: ListTableRow) => row.guidance },
  ] satisfies ReadonlyArray<ViewColumn<ListTableRow>>;
};

const guidanceFor = (item: ListItem): string => {
  if (item.assessment === undefined) return ABSENT;
  if (item.assessment.state === "unknown") return item.assessment.reason;
  const deprecation = "deprecation" in item.assessment ? item.assessment.deprecation : undefined;
  const archival = "archival" in item.assessment ? item.assessment.archival : undefined;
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
const sourceText = ({ source, name }: ListItem, verbose: boolean): string => {
  switch (source.kind) {
    case "registry":
      return verbose
        ? source.locator
        : (REGISTRY_SOURCE_NAME.exec(source.locator)?.[1] ?? source.kind);
    case "git": {
      if (verbose || !source.locator.startsWith("github:")) return source.locator;
      const coordinate = parseForgeCoordinate("github", source.locator.slice("github:".length));
      if (Result.isFailure(coordinate)) return source.locator;
      const { repository, ref, subPath } = coordinate.success;
      // A pin or an aliased subpath distinguishes this selection from the repository default.
      if (
        Option.isSome(ref) ||
        (Option.isSome(subPath) && subPath.value.split("/").at(-1) !== name)
      )
        return source.locator;
      return repository;
    }
    case "package":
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

const toRow = (
  item: ListItem,
  labels: ReadonlyMap<string, string>,
  verbose: boolean,
): ListTableRow => ({
  item,
  managedBy: managementText(item, labels, verbose),
  packs: item.packOrigins ?? [],
  extension: extensionName(itemRef(item)),
  type: item.type,
  management: item.management,
  present: presence(item),
  enabled: item.enabled,
  version: item.version ?? ABSENT,
  source: sourceText(item, verbose || item.type === "mcp-server"),
  state: item.assessment?.state ?? "not-checked",
  lifecycle: [
    ...(item.assessment === undefined || !("deprecation" in item.assessment) ? [] : ["deprecated"]),
    ...(item.assessment === undefined || !("archival" in item.assessment) ? [] : ["archived"]),
  ].join(", "),
  guidance: guidanceFor(item),
  configuredAgents: inventoryAgentNames(item.agents.configured),
  observedAgents: inventoryAgentNames(item.agents.observed),
  observedCount: item.agents.observed.length,
});

const inventorySummary = (
  rows: ReadonlyArray<ListTableRow>,
  type: InstallableExtensionType | undefined,
): ReadonlyArray<Text> => {
  const flagged = rows.filter(needsAttention).length;
  const uncertain = rows.filter((row) => row.present === null).length;
  const inline = new Set(
    rows.flatMap(({ item }) => (item.source.kind === "inline" ? [item.name] : [])),
  );
  const enabled = rows.filter((row) => row.enabled === true).length;
  return [
    ...(type === undefined
      ? inventoryCounts(
          rows.map(({ item }) => item),
          inline,
        ).map((part) => emphatic(part))
      : [
          [
            extensionHeading(
              type,
              count(rows.length, extensionTypePresentation(type).noun.singular),
            ),
          ],
        ]),
    flagged > 0
      ? attention(`${String(flagged)} ${flagged === 1 ? "needs" : "need"} attention`, true)
      : enabled === rows.length
        ? "All enabled"
        : `${String(enabled)} enabled`,
    ...(uncertain === 0 ? [] : [`${String(uncertain)} with unknown presence`]),
  ];
};

/** Inspect a specific affected source when there is one. */
const listNext = (items: ReadonlyArray<ListItem>): ReadonlyArray<FailureSuggestedAction> => {
  const missingSkill = items.find(
    (item) =>
      item.type === "skill" &&
      item.source.kind === "bundled" &&
      item.fqn === OFFICIAL_AXM_SKILL.fqn &&
      item.installed === false,
  );
  const item = items.find((candidate) => candidate !== missingSkill && lintExplains(candidate));
  const recovery = missingSkill === undefined ? [] : [restoreBundledAxmSkill(missingSkill.scope)];
  if (item === undefined) return recovery;
  const fqn = selectionFqn(item);
  const scope =
    item.scope === "user" ? [recoveryOption("--scope", publicRecoveryValue("user"))] : [];
  return [
    ...recovery,
    { description: "Diagnose local issues", invocation: { command: ["lint"], arguments: scope } },
    {
      description: "Inspect the affected source",
      invocation: {
        command: ["show"],
        arguments: [
          ...scope,
          ...(fqn === undefined ? [recoveryOption("--type", publicRecoveryValue(item.type))] : []),
          recoveryPositional(publicRecoveryValue(fqn ?? item.name)),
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
        statement: "No AXM workspace in this project yet",
        next: [
          {
            description: "Set up your workspace",
            invocation: { command: ["init"], arguments: [] },
          },
        ],
      };
    case "empty-project":
      return {
        statement: "No extensions or MCP connections in this project",
        next: [
          {
            description: "Find your first extension",
            invocation: { command: ["discover"], arguments: [] },
          },
        ],
      };
    case "empty-user":
      return { statement: "No extensions or MCP connections for this user" };
  }
};

export interface ListSelection {
  readonly types?: ReadonlyArray<InstallableExtensionType>;
  readonly agents?: ReadonlyArray<string>;
  readonly byPack?: boolean;
  readonly coverage?: ExtensionListDocument["coverage"];
}

interface ListOptions extends ListSelection {
  readonly items: ReadonlyArray<ListItem>;
  readonly filter: ExtensionListFilter;
  readonly emptyState?: EmptyInventory;
}

const noMatches = (options: ListOptions): EmptyResult => {
  const types = options.types ?? [];
  const agents = options.agents ?? [];
  const plural =
    list(types.map((type) => extensionTypePresentation(type).noun.plural)) ||
    (options.filter === "all" ? "extensions or MCP connections" : "extensions");
  const selectedAgents = agents.length > 0 ? inventoryAgentNames(agents) : undefined;
  if (options.filter !== "all") {
    const unknown = options.coverage?.unknown ?? 0;
    const forAgents = selectedAgents === undefined ? "" : ` for ${selectedAgents}`;
    return {
      statement: `No ${options.filter === "lifecycle" ? "deprecated or archived" : options.filter} ${plural} found${forAgents}`,
      facts: [unknown > 0 ? `${String(unknown)} could not be assessed` : undefined],
    };
  }
  if (options.emptyState === "no-workspace" || (types.length === 0 && selectedAgents === undefined))
    return emptyInventory(options.emptyState ?? "empty-project");
  if (selectedAgents !== undefined) {
    const type = types.length === 1 ? types[0] : undefined;
    return {
      statement: `No ${plural} match ${selectedAgents}`,
      next: [
        {
          description: `Show all ${plural}`,
          invocation:
            type === undefined
              ? {
                  command: ["list"],
                  arguments: types.map((value) =>
                    recoveryOption("--type", publicRecoveryValue(value)),
                  ),
                }
              : { command: [extensionTypePresentation(type).route, "list"], arguments: [] },
        },
      ],
    };
  }
  return {
    statement: `No ${plural} match this selection`,
    next: [
      {
        description: "Show the complete inventory",
        invocation: { command: ["list"], arguments: [] },
      },
    ],
  };
};

export const listSuggestions = (options: ListOptions): ReadonlyArray<FailureSuggestedAction> =>
  options.items.length === 0
    ? (noMatches(options).next ?? [])
    : options.filter === "all"
      ? listNext(options.items)
      : [];

const typeGroups = (rows: ReadonlyArray<ListTableRow>) =>
  Object.values(Arr.groupBy(rows, (row) => row.type)).map((members) => {
    const type = members[0].type;
    const label =
      type === "mcp-server"
        ? "MCP connections"
        : extensionTypePluralLabels[extensionTypeToPlural[type]];
    const title: ReadonlyArray<Span> = [
      extensionHeading(type, label),
      { text: ` (${String(members.length)})`, tone: "dim" },
    ];
    return { title, members };
  });

/** A shared member appears under each contributor. Summary and coverage use the original rows. */
const packGroups = (rows: ReadonlyArray<ListTableRow>) => {
  const groups = new Map<string, ListTableRow[]>();
  const direct: ListTableRow[] = [];
  const inline: ListTableRow[] = [];
  const other: ListTableRow[] = [];
  for (const row of rows) {
    if (row.type === "pack") continue;
    if (row.item.source.kind === "inline") {
      inline.push(row);
      continue;
    }
    if (row.packs.length === 0) {
      if (row.management === "direct") direct.push(row);
      else other.push(row);
      continue;
    }
    for (const ref of row.packs) {
      const members = groups.get(ref) ?? [];
      members.push({
        ...row,
        managedBy: row.management === "direct" ? "direct + member" : "member",
      });
      groups.set(ref, members);
    }
  }
  return [
    ...typeGroups(rows.filter((row) => row.type === "pack")),
    ...[...groups]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ref, members]) => ({ title: extensionTitle("pack", ref), members })),
    { title: emphatic("Direct only"), members: direct },
    { title: emphatic("Inline MCP connections"), members: inline },
    { title: emphatic("Other extensions"), members: other },
  ].filter(({ members }) => members.length > 0);
};

export const listDoc = (
  options: ListOptions & {
    readonly verbose?: boolean;
    readonly nativeLocations?: ExtensionInventoryDocument["nativeLocations"];
    readonly nativeLocationCounts?: ExtensionInventoryDocument["nativeLocationCounts"];
    readonly conditions?: ReadonlyArray<FormatLine>;
    readonly next?: ReadonlyArray<FailureSuggestedAction>;
  },
): Lines => {
  const type = options.types?.length === 1 ? options.types[0] : undefined;
  const verbose = options.verbose === true;
  const labels = packLabels(options.items);
  const rows = options.items.map((item) => toRow(item, labels, verbose));
  const groups = options.byPack ? packGroups(rows) : typeGroups(rows);
  const observationsVary = rows.some((row) => row.observedAgents !== rows[0]?.observedAgents);
  const groupObservations =
    groups.length > 1 &&
    observationsVary &&
    groups.every(({ members }) =>
      members.every((row) => row.observedAgents === members[0]?.observedAgents),
    );
  const compactObservations =
    !verbose &&
    !groupObservations &&
    (observationsVary || rows.length === 1) &&
    rows.some((row) => row.observedCount > MAX_AGENT_NAMES);
  const headings = new Map<ListTableRow, Text>();
  for (const { title, members } of groups) {
    const first = members[0];
    if (first === undefined) continue;
    const observed = groupObservations ? observedFact(first, verbose) : undefined;
    headings.set(
      first,
      observed === undefined ? title : [...title, { text: `\n${observed}`, tone: "dim" }],
    );
  }
  const coverage = options.coverage;
  const next = options.next ?? listSuggestions(options);
  const native = options.nativeLocationCounts;
  const includesConnections = rows.some((row) => row.type === "mcp-server");
  const filterLabel = options.filter === "lifecycle" ? "deprecated or archived" : options.filter;
  const columns = extensionListColumns(
    verbose,
    type,
    compactObservations,
    includesConnections,
  ).filter(({ header }) => {
    if ((header === "Found in" || header === "Found directly in") && groupObservations)
      return false;
    if (header === "Assessment" || header === "Guidance") return options.filter !== "all";
    return true;
  });
  return inventoryDoc<ListTableRow>({
    rows: groups.flatMap(({ members }) => members),
    ...(type === undefined || options.byPack ? { groupHeading: (row) => headings.get(row) } : {}),
    columns: [
      ...columns,
      ...(type === undefined
        ? []
        : inventoryDetails(type, options.items, options.nativeLocations, verbose)),
    ],
    summaryTail: [
      ...(compactObservations ? ["Show agent names with --verbose"] : []),
      ...(native === undefined || type === undefined
        ? []
        : [
            count(native.units, "agent entry", "agent entries"),
            count(native.physicalLocations, "path"),
            count(native.configuredConsumers, "configured agent"),
            ...(native.unverifiedItems === 0
              ? []
              : [`${String(native.unverifiedItems)} with unverified agent paths`]),
          ]),
    ],
    summary:
      coverage === undefined
        ? inventorySummary(rows, type)
        : [
            count(
              rows.filter((row) => row.state !== "unknown").length,
              `${filterLabel} ${includesConnections ? "item" : "extension"}`,
            ),
            `checked ${String(coverage.checked)}/${String(coverage.eligible)}`,
            `${String(coverage.unknown)} unknown`,
            `${String(coverage.notApplicable)} not applicable`,
          ],
    mark: (row) => (needsAttention(row) ? "warn" : undefined),
    ...(options.conditions === undefined ? {} : { conditions: options.conditions }),
    next,
    empty: { ...noMatches(options), next },
  });
};
