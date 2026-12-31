import * as textFormat from "./screen/paint-text.js";
import {
  writeNote,
  writeResult,
  ABSENT,
  INTERRUPTED_IN_FLIGHT,
  NOT_TRIED,
  Output,
  UNREPORTED_REASON,
  VERBOSE_DETAILS_HINT,
  VERBOSE_LIST_HINT,
  agentOutputStatusLabel,
  artifactChange,
  artifactChangeMark,
  blockingClass,
  capitalized,
  celebration,
  count,
  disposition,
  emphatic,
  extensionLabel,
  extensionName,
  fragment,
  invocation,
  pathSpan,
  plain,
  versionMove,
  warnedAction,
  exitPhrase,
  factParts,
  interruptionPhrase,
  joined,
  dispositionStatement,
  ledgerViewPolicy,
  notTriedReason,
  operationTitle,
  nothingChangedVerdict,
  outcomeHeadline,
  rolledBackVerdict,
  scopePhrase,
  list,
  planVerdict,
  plannedArtifactChange,
  resultLedgerColumns,
  conditionDoc,
  NO_CHANGES_MADE,
  operationResultDoc,
  titleDoc,
  suggestionsDoc,
  type FormatLine,
  sharedDispositionStatement,
  verdictFacts,
  type VerdictPhrase,
  subjectHeader,
  subjectNoun,
  unitState,
  PROSE_SEPARATOR,
  unitStateChange,
  type Lines,
  type LedgerColumn,
  type LedgerFold,
  type LedgerRow,
  type Text,
  type Tone,
} from "./screen/index.js";
import {
  PlanInteractionFailed,
  renderCommandInvocation,
  credentialFreeLocatorRecoveryValue,
  publicRecoveryValue,
  recoveryPositional,
  recoverySwitch,
  countUnitStates,
  changedMemberCount,
  changedMembers,
  extensionFromStepKey,
  nestedMembers,
  proposesChange,
  summarizeProposals,
  operationNativeLocations,
  defaultOperationPresentation,
  type CommandInvocation,
  deriveOperationOutcome,
  settledUnitNativeLocations,
  presentationOf,
  type JobStepArtifact,
  type JobStepArtifactReference,
  type MaterializationTransition,
  type OperationPresentation,
  type OperationWarning,
  type OperationResult,
  type UnitResult,
  type UnitState,
} from "@agentxm/workspace-kernel/operations";

import { redactCredentialText } from "@agentxm/host-primitives";
import * as Ref from "effect/Ref";
import { OperationInvocation } from "./cli-runtime/operation-invocation.js";
import * as Option from "effect/Option";
import * as Effect from "effect/Effect";

import { isConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import { isInstallableExtensionType } from "@agentxm/extension-model/unstable/extensions/installable-types";
import { AGENT_DESCRIPTORS } from "@agentxm/extension-model/unstable/agents/registry";
import type { SuggestedAction } from "@agentxm/registry-protocol/unstable/suggested-action";

import {
  combineNativeLocationOutcomes,
  type NativeLocationOutcome,
} from "@agentxm/workspace-kernel/locations";

import { Verbosity, type VerbosityLevel } from "./cli-flags/index.js";

import { releaseAgeDoc, releaseAgeResultFields, releaseAgeRows } from "./release-age-output.js";
import { operationExitCode } from "./operation-exit-code.js";
import {
  NO_SCOPED_ROUTES,
  commandForScope,
  currentWorkspaceScoping,
  type WorkspaceScoping,
} from "./root/shared/scoped-command.js";

/**
 * Separates the parts of one cell or aside. The painter owns the separator
 * glyph, which a view cannot reach and must not spell, so a cell that carries
 * several facts joins them as prose instead.
 */
const artifactPaths = (artifact: JobStepArtifact, saidOnce: (path: string) => boolean): string =>
  artifact.targets === undefined || artifact.targets.length === 0
    ? saidOnce(artifact.path)
      ? ""
      : withLastWrite(artifact.path, regionModified(artifact, artifact.path))
    : artifact.targets
        .filter((target) => !saidOnce(target.path))
        .map((target) =>
          withLastWrite(
            target.entryName === undefined ? target.path : `${target.path} (${target.entryName})`,
            target.lastWrite === "modified" || regionModified(artifact, target.path),
          ),
        )
        .join(", ");

/** Marks a path whose planned rewrite replaces output edited since AXM last wrote it. */
const withLastWrite = (label: string, modified: boolean): string =>
  modified ? `${label} (modified since last write)` : label;

/**
 * Whether a managed region in the file at `path` was edited since AXM last
 * wrote it. A region names its file from the workspace or in full, so the
 * row's path may be the tail.
 */
const regionModified = (artifact: JobStepArtifact, path: string): boolean =>
  (artifact.managedRegions ?? []).some((region) => {
    if (region.lastWrite !== "modified") return false;
    const file = region.path.split("#", 1)[0] ?? region.path;
    return file === path || file.endsWith(`/${path}`);
  });

/**
 * Whether a path is named once for the whole operation rather than on each
 * row. `omit` leaves a row only its paths edited since AXM last wrote them;
 * `size` also keeps the count of files the change writes.
 */
type SaidOnce = ((path: string) => boolean) | "omit" | "size";

const onEveryRow: SaidOnce = () => false;

/** The paths a changed artifact wrote to, as its row would name them. */
const artifactTargetPaths = (artifact: JobStepArtifact): ReadonlyArray<string> =>
  artifact.targets === undefined || artifact.targets.length === 0
    ? [artifact.path]
    : artifact.targets.map((target) => target.path);

/**
 * Whether a row's path is one of the operation's native locations, which the
 * line beneath the ledger names together. A row spells a path from the
 * workspace and a location spells it in full, so the row's is the tail.
 */
const nativeLocationPath =
  (locations: ReadonlyArray<NativeLocationOutcome>): ((path: string) => boolean) =>
  (path) =>
    locations.some(
      (location) => location.address.path === path || location.address.path.endsWith(`/${path}`),
    );

/**
 * The detail column: what a reader needs beyond the name, the version, and
 * the outcome. It is the ledger's elastic column, so it takes the spare width
 * and is the first to give way when there is none.
 */
const detailCell = (
  artifact: JobStepArtifact | undefined,
  extra: ReadonlyArray<string | undefined>,
  saidOnce: SaidOnce = onEveryRow,
): string =>
  joined([
    // A package file count may exclude settings and other listed targets.
    saidOnce === "omit" ||
    artifact?.fileCount === undefined ||
    (artifact.targets?.length ?? 0) > artifact.fileCount
      ? undefined
      : count(artifact.fileCount, "file"),
    ...extra,
    artifact === undefined
      ? undefined
      : artifactPaths(
          artifact,
          saidOnce === "omit" || saidOnce === "size" ? unmodifiedPath(artifact) : saidOnce,
        ),
  ]);

/** Whether a path holds nothing edited since AXM last wrote it. */
const unmodifiedPath =
  (artifact: JobStepArtifact) =>
  (path: string): boolean =>
    !regionModified(artifact, path) &&
    !artifact.targets?.some((target) => target.path === path && target.lastWrite === "modified");

/**
 * What a location policy means to a reader. A policy this view has no words
 * for still shows by its own name rather than go unsaid.
 */
const LOCATION_POLICIES: Readonly<Record<string, string>> = {
  "workspace-shared-skills": "Includes the shared skills location that AXM keeps by policy.",
};

// A migration settles atomically, but the reader decides about the individual
// installs and withdrawals. Keep failures on the unit that actually failed.
const ledgerUnits = (
  presentation: OperationPresentation,
  unit: UnitResult<unknown>,
): ReadonlyArray<UnitResult<unknown>> => {
  const members = unit.artifact?.members;
  if (
    presentation.verb.imperative !== "migrate" ||
    !members?.length ||
    (unit.state !== "ready" && unit.state !== "committed")
  )
    return [unit];
  return members.map(({ id, label, changed, artifact }) => ({
    id,
    label,
    artifact,
    proposal: changed ? artifact.change : "unchanged",
    state: unit.state === "ready" || changed ? unit.state : "unchanged",
  }));
};

const explainsRetention = (unit: { readonly artifact?: JobStepArtifact }) =>
  unit.artifact?.retainedByPacks !== undefined ||
  unit.artifact?.packWithdrawal?.some((pack) => pack.retainedMembers.length > 0) === true;

const nativeLocationsDoc = (
  locations: ReadonlyArray<NativeLocationOutcome>,
  detailed: boolean,
  planned: boolean,
  named: ReadonlyArray<string> = [],
  retainedExplained = false,
): Lines => {
  if (locations.length === 0) return [];
  const physical = new Set(
    locations.map((location) => JSON.stringify([location.scope, location.address.path])),
  ).size;
  const consumers = new Set(locations.flatMap((location) => location.configuredConsumers)).size;
  const policies = [...new Set(locations.flatMap((location) => location.policyReasons))];
  return [
    ...(!detailed
      ? []
      : [
          textFormat.paragraph({
            tone: "dim",
            text: `${count(physical, planned ? "planned location" : "location")} for ${count(consumers, "configured agent")}.`,
          }),
        ]),
    // The destinations the rows above would each have repeated, named once.
    ...(named.length === 0
      ? []
      : [textFormat.paragraph({ tone: "dim", text: named.join(PROSE_SEPARATOR) })]),
    ...(detailed && !planned ? policies : []).map((reason) =>
      textFormat.paragraph({
        tone: "dim",
        text: LOCATION_POLICIES[reason] ?? redactCredentialText(reason),
      }),
    ),
    ...locations
      .filter(
        (location) =>
          detailed ||
          (planned && location.ownership === "declared") ||
          (location.state === "retained" &&
            (!retainedExplained ||
              location.ownership !== "owned" ||
              location.configuredConsumers.length === 0)) ||
          location.state === "blocked" ||
          location.state === "unverified" ||
          location.availability.some((entry) => entry.state === "unavailable"),
      )
      .map((location) => {
        // Removing a managed section deliberately ends delivery. The final
        // reader observations belong in verbose evidence, not a warning.
        if (
          !detailed &&
          location.state === "removed" &&
          location.ownership === "owned" &&
          location.address.kind === "region" &&
          location.reason === undefined
        ) {
          const { path, region } = location.address;
          const file = path.split(/[\\/]/u).at(-1) ?? path;
          const agents = location.configuredConsumers.map(agentDisplayName);
          return textFormat.paragraph({
            tone: "dim",
            text: redactCredentialText(
              `${planned ? "Would remove" : "Removed"} the ${region} section from ${file}${agents.length > 0 ? ` for ${list(agents)}` : ""}`,
            ),
          });
        }
        const address =
          location.address.kind === "key-path"
            ? `${location.address.path} ${JSON.stringify(location.address.keys)}`
            : location.address.kind === "hook-registrations"
              ? `${location.address.path} (${location.address.settingsKey}; scripts under ${location.address.scriptRoots.join(", ")})`
              : location.address.kind === "region"
                ? `${location.address.path} (region ${JSON.stringify(location.address.region)})`
                : location.address.path;
        const aliases = location.aliases.filter((alias) => alias !== location.address.path);
        const groups = new Map<string, Set<string>>();
        for (const entry of location.availability) {
          if (entry.state !== "unavailable" && (!detailed || entry.reason === undefined)) continue;
          const reason =
            entry.reason === undefined
              ? entry.state
              : `${entry.state} (${cellReason(entry.reason)})`;
          const names = groups.get(reason) ?? new Set<string>();
          names.add(agentDisplayName(entry.agentId));
          groups.set(reason, names);
        }
        const availability = [...groups].map(([reason, names]) => `${list([...names])} ${reason}`);
        const state =
          planned &&
          (location.state === "created" ||
            location.state === "updated" ||
            location.state === "removed")
            ? `would ${location.state.slice(0, -1)}`
            : location.state;
        return textFormat.paragraph({
          tone:
            location.state === "blocked" ||
            location.availability.some((entry) => entry.state === "unavailable")
              ? "warn"
              : "dim",
          text: redactCredentialText(
            `${address}: ${state}${location.reason === undefined ? "" : `; ${cellReason(location.reason)}`}${detailed && aliases.length > 0 ? `; aliases ${aliases.join(", ")}` : ""}${availability.length > 0 ? `; ${availability.join("; ")}` : ""}`,
          ),
        });
      }),
  ];
};

/**
 * The version column: what the unit moved between where both ends are known,
 * the version it reached where only that is known, and — for a unit that did
 * not settle — the version still installed, because that is the fact a reader
 * acts on. Units without version evidence leave the cell empty.
 */
const versionCell = (artifact: JobStepArtifact | undefined): Text => {
  const version =
    artifact?.version === undefined || artifact.version.length === 0 ? undefined : artifact.version;
  const previous =
    artifact?.previousVersion === undefined || artifact.previousVersion.length === 0
      ? undefined
      : artifact.previousVersion;
  if (version === undefined) return previous === undefined ? ABSENT : "from " + previous;
  return versionMove(previous, version);
};

/**
 * Plan, progress, and result ledgers differ only in their third column — what
 * is planned against what happened — so both are built from one shape.
 */
const ledgerColumns = (
  presentation: OperationPresentation,
  outcomeHeader: "Plan" | "Status",
): ReadonlyArray<LedgerColumn> => resultLedgerColumns(subjectHeader(presentation), outcomeHeader);

/**
 * A pack's members as a ledger of their own beneath the pack's row. It needs
 * no header, because the pack's row already says what the change is.
 */
const MEMBER_COLUMNS: ReadonlyArray<LedgerColumn> = [
  { header: "", role: "name" },
  { header: "", role: "fixed", priority: "required" },
];

/** The words a closure's headline counts each kind of change with. */
const CLOSURE_CHANGES = [
  { change: "created", imperative: "install", past: "installed" },
  { change: "updated", imperative: "update", past: "updated" },
  { change: "removed", imperative: "remove", past: "removed" },
] as const;

/**
 * A closure's headline: every extension it changes, whether a command
 * selected it or a pack reached it, counted once by the change it makes. A
 * single kind of change reads in the operation's own verb; mixed kinds name
 * each, so a pack update that adds members does not call them updates.
 */
const closureClaim = (
  presentation: OperationPresentation,
  units: ReadonlyArray<UnitResult<unknown>>,
  phase: "preview" | "apply" | "settled",
): string => {
  const settled = phase === "settled";
  const tally = new Map<JobStepArtifact["change"], number>();
  const add = (change: JobStepArtifact["change"] | undefined) => {
    if (change !== undefined && change !== "unchanged")
      tally.set(change, (tally.get(change) ?? 0) + 1);
  };
  for (const unit of units) {
    if (settled ? unit.state !== "committed" : unit.state !== "ready") continue;
    const change = settled ? unit.artifact?.change : unit.proposal;
    if (change === "created" || change === "updated" || change === "removed") add(change);
  }
  for (const change of changedMembers(units, settled ? "committed" : "proposed").values())
    add(change);
  const total = [...tally.values()].reduce((sum, n) => sum + n, 0);
  const lead = settled
    ? presentation.verb.past
    : `${phase === "preview" ? "Would" : "Ready to"} ${presentation.verb.imperative}`;
  const kinds = CLOSURE_CHANGES.filter(({ change }) => tally.has(change));
  if (kinds.length <= 1) return `${lead} ${count(total, "extension")}`;
  const parts = kinds.map(
    ({ change, imperative, past }) =>
      `${settled ? past : imperative} ${String(tally.get(change) ?? 0)}`,
  );
  const phrase = parts.join(" and ");
  return `${settled ? capitalized(phrase) : `${phase === "preview" ? "Would" : "Ready to"} ${phrase}`} ${total === 1 ? "extension" : "extensions"}`;
};

// One atomic operation can edit several members or withdraw several packs.
// Count the requested subjects once, even when two packs share an extension.
const packClaim = (
  presentation: OperationPresentation,
  units: ReadonlyArray<UnitResult<unknown>>,
  phase: "preview" | "apply" | "settled",
  changes: { readonly direct: number; readonly members: number },
): string | undefined => {
  const prefix = phase === "preview" ? "Would" : "Ready to";
  const verb =
    phase === "settled" ? presentation.verb.past : `${prefix} ${presentation.verb.imperative}`;
  const unit = units.length === 1 ? units[0] : undefined;
  if (presentation.verb.imperative === "migrate") return undefined;
  const editsPacks = units.some(
    (each) =>
      each.artifact?.packMembership !== undefined || each.artifact?.packWithdrawal !== undefined,
  );
  if (changes.members > 0 && !editsPacks) return closureClaim(presentation, units, phase);
  if (
    changes.members > 0 &&
    unit?.artifact?.packMembership === undefined &&
    unit?.artifact?.packWithdrawal === undefined
  ) {
    const pack = unit?.artifact?.members?.some(
      (member) => extensionFromStepKey(member.id)?.type === "pack",
    );
    const direct = pack
      ? count(changes.direct, "pack")
      : count(changes.direct, presentation.subject.singular, presentation.subject.plural);
    // Beside other kinds of extension, "member" alone does not say of what.
    return `${verb} ${direct} and ${count(changes.members, pack ? "member" : "pack member")}`;
  }
  if (unit?.artifact === undefined) return undefined;
  const artifact = unit.artifact;
  if (artifact.retainedByPacks !== undefined) {
    if (changes.direct === 0)
      return `${phase === "settled" ? "Kept" : `${prefix} keep`} ${unit.label}`;
    return `${phase === "settled" ? "Removed" : `${prefix} remove`} ${unit.label} from your direct dependencies`;
  }
  if (changes.direct === 0) return undefined;
  if (artifact.packMembership !== undefined) {
    const { pack } = artifact.packMembership;
    const direction = presentation.verb.imperative === "add" ? "to" : "from";
    return `${verb} ${count(changes.members, "member")} ${direction} ${pack}`;
  }
  if (artifact.packWithdrawal !== undefined) {
    const packs = artifact.packWithdrawal;
    const names = new Set(packs.map(({ pack }) => pack));
    const subject = names.size === 1 ? packs[0]?.pack : count(names.size, "pack");
    return changes.members === 0
      ? `${verb} ${subject}`
      : `${verb} ${subject} and ${count(changes.members, "exclusive member")}`;
  }
  return undefined;
};

const sharedMember = (name: string, owner: string): LedgerRow => ({
  depth: 1,
  mark: "info",
  cells: [extensionName(name, "auto"), "", "shared", "with " + owner],
});

/** The pack opens a group. Its members say which packages stay in use. */
const withdrawalRows = (
  artifact: JobStepArtifact,
  settled: boolean,
  detailed: boolean,
): ReadonlyArray<LedgerRow> => {
  const remove = settled ? "removed" : "remove";
  const packs = artifact.packWithdrawal ?? [];
  const owners = new Map<string, string>();
  const keptRows = (names: ReadonlyArray<string>): ReadonlyArray<LedgerRow> => {
    const origins = names.map((name) => list(artifact.retainedMemberOrigins?.[name] ?? []));
    const common = names.length > 1 && new Set(origins).size === 1 ? origins[0] : undefined;
    return names.map((name, index) => {
      const origin = origins[index];
      const reason = common ? "" : origin ? "Required by " + origin : "Still required";
      return {
        depth: 1,
        mark: "unchanged",
        cells: [extensionName(name, "auto"), "", settled ? "kept" : "keep", reason],
        ...(common && index === names.length - 1
          ? {
              children: [
                textFormat.paragraph({
                  tone: "dim",
                  text: `All ${String(names.length)} kept members are required by ${common}.`,
                }),
              ],
            }
          : {}),
      };
    });
  };
  return packs.flatMap((pack, index): ReadonlyArray<LedgerRow> => [
    {
      mark: "remove",
      cells: [
        extensionName(pack.pack, "auto"),
        "",
        pack.registrationOnly ? (settled ? "unregistered" : "unregister") : remove,
        pack.registrationOnly ? "Keep package content" : "",
      ],
      ...(index === packs.length - 1
        ? {
            children: [
              ...rowChildren({ artifact }, detailed),
              ...[detailCell(artifact, [], detailed ? onEveryRow : "omit")]
                .filter(Boolean)
                .map((text) => textFormat.paragraph({ tone: "dim", text })),
            ],
          }
        : {}),
    },
    ...pack.removedMembers.map((name): LedgerRow => {
      const owner = owners.get(name);
      if (owner) return sharedMember(name, owner);
      owners.set(name, pack.pack);
      return { depth: 1, mark: "remove", cells: [extensionName(name, "auto"), "", remove, ""] };
    }),
    ...keptRows(pack.retainedMembers),
  ]);
};

const membershipChildren = (artifact: JobStepArtifact | undefined): Lines => {
  if (artifact?.packMembership === undefined) return [];
  return [
    textFormat.ledger({
      columns: MEMBER_COLUMNS,
      rows: artifact.packMembership.members.map((member) => ({
        mark: member.before === null ? "create" : member.after === null ? "remove" : "update",
        cells: [
          extensionName(member.member, "auto"),
          member.before === null
            ? member.after
            : member.after === null
              ? member.before
              : `${member.before} to ${member.after}`,
        ],
      })),
    }),
  ];
};

const publicLocator = (value: string) =>
  credentialFreeLocatorRecoveryValue(value)._tag === "Protected"
    ? "(protected source)"
    : redactCredentialText(value);

const sourceSwitchChildren = (artifact: JobStepArtifact | undefined): Lines => {
  const sourceSwitch = artifact?.sourceSwitch;
  if (sourceSwitch === undefined) return [];
  const dependencyChanges = [
    ...sourceSwitch.dependencies.added.map((member) => `added ${member}`),
    ...sourceSwitch.dependencies.removed.map((member) => `removed ${member}`),
    ...sourceSwitch.dependencies.changed.map((member) => `changed ${member}`),
  ];
  const packMemberChanges: Lines = (sourceSwitch.packMembers ?? []).map((member) => {
    const describe = (endpoint: (typeof member)["before"] | (typeof member)["after"]): string =>
      endpoint === undefined
        ? "absent"
        : `${endpoint.family} ${publicLocator(endpoint.locator)} (${endpoint.resolution})`;
    return textFormat.paragraph({
      tone: "dim",
      text: `Pack member ${member.disposition}: ${member.member}; prior ${describe(member.before)}; target ${describe(member.after)}`,
    });
  });
  return [
    textFormat.paragraph({
      tone: "dim",
      text: `Source: ${sourceSwitch.before.family} ${publicLocator(sourceSwitch.before.locator)} to ${sourceSwitch.after.family} ${publicLocator(sourceSwitch.after.locator)}`,
    }),
    textFormat.paragraph({
      tone: "dim",
      text: `Content: ${sourceSwitch.content} (${sourceSwitch.before.treeIntegrity} to ${sourceSwitch.after.treeIntegrity})`,
    }),
    textFormat.paragraph({
      tone: "dim",
      text: `Dependencies: ${sourceSwitch.dependencies.effect}${dependencyChanges.length === 0 ? "" : ` (${dependencyChanges.join(", ")})`}`,
    }),
    textFormat.paragraph({
      tone: "dim",
      text: `Agent files: ${sourceSwitch.managedOutputs.detail}`,
    }),
    textFormat.paragraph({
      tone: "dim",
      text: `Guarantees: gained ${sourceSwitch.guarantees.gained.join(", ") || "none"}; lost ${sourceSwitch.guarantees.lost.join(", ") || "none"}`,
    }),
    ...packMemberChanges,
  ];
};

// A single sync step carries a structured identity. Its label is the
// serialized transition, not the name to put in a ledger or a warning.
const unitName = (unit: UnitResult<unknown>): string =>
  unit.transitions?.length === 1 ? (unit.transitions[0]?.name ?? unit.label) : unit.label;

const nameCell = (unit: UnitResult<unknown>) => {
  const pack = unit.artifact?.packMembership?.pack;
  const change = unit.transitions?.length === 1 ? unit.transitions[0] : undefined;
  return pack === undefined && change !== undefined && isInstallableExtensionType(change.type)
    ? [extensionLabel(change.type, change.name)]
    : extensionName(pack ?? unitName(unit), "auto");
};

const transitionReasons: Readonly<Record<string, string>> = {
  "missing-resolution": "No saved resolution",
  missing: "Package files missing",
  corrupt: "Package files damaged",
  incomplete: "Package files incomplete",
  "wrong-origin": "Source changed",
  "constraint-mismatch": "Version outside the requested range",
  "materialization-mismatch": "Package files differ from the saved copy",
  "stale-projection": "Agent files out of date",
};

const transitionDoc = (
  change: MaterializationTransition,
  unit: { readonly state?: UnitState; readonly artifact?: JobStepArtifact },
  detailed: boolean,
): Lines => {
  const { previous, proposed, downgrade } = change;
  const source = (endpoint: MaterializationTransition["proposed"]) => {
    const { kind, identity, locator } = endpoint.source;
    const showLocation =
      detailed || (previous !== null && previous.source.locator !== proposed.source.locator);
    const location = showLocation && locator !== identity ? ` (${publicLocator(locator)})` : "";
    return `${kind} ${publicLocator(identity)}${location}`;
  };
  const from = previous === null ? undefined : source(previous);
  const to = source(proposed);
  const different =
    previous !== null &&
    (previous.source.identity !== proposed.source.identity ||
      previous.source.kind !== proposed.source.kind ||
      previous.source.locator !== proposed.source.locator ||
      previous.version !== proposed.version);
  const applied = unit.state === "committed";
  const repair =
    previous !== null &&
    (change.observedReason === "stale-projection" || !different) &&
    ["missing", "corrupt", "incomplete", "materialization-mismatch", "stale-projection"].includes(
      change.observedReason,
    );
  const facts = [
    different && previous !== null
      ? `Previously ${from} ${previous.version ?? "(version unknown)"}`
      : undefined,
    `${applied ? "From" : "Requested"} ${to}${applied && unit.artifact?.version === proposed.version ? "" : ` ${proposed.version ?? "(version unknown)"}`}`,
    downgrade === true ? "Downgrade" : downgrade === null ? "Versions not comparable" : undefined,
    repair ? (applied ? "Repaired" : "Repair") : undefined,
    detailed || repair ? transitionReasons[change.observedReason] : undefined,
  ];
  return [textFormat.paragraph({ tone: downgrade === true ? "warn" : "dim", text: joined(facts) })];
};

/**
 * Where an applied update's installed changelog is and which of the versions
 * it moved across have entries there: parsed version numbers and a path,
 * never text taken from the file.
 */
const changelogPointer = (artifact: JobStepArtifact | undefined): Lines => {
  const changelog = artifact?.changelog;
  if (changelog === undefined) return [];
  const text =
    changelog.versions.length > 0
      ? `CHANGELOG.md has entries for ${changelog.versions.join(", ")}: ${changelog.path}`
      : `CHANGELOG.md has no entries after ${artifact?.previousVersion ?? "the previous version"}: ${changelog.path}`;
  return [textFormat.paragraph({ tone: "dim", text })];
};

/**
 * Per-agent output statuses and pack membership beneath the row they belong to. A
 * pack's members are the substance of its change, so they always show;
 * verbose level adds every agent to the agents that did not take the change,
 * because those are the ones a reader has to act on either way.
 */
const rowChildren = (
  unit: {
    readonly state?: UnitState;
    readonly transitions?: ReadonlyArray<MaterializationTransition>;
    readonly artifact?: JobStepArtifact;
    readonly agentOutputStatuses?: UnitResult<unknown>["agentOutputStatuses"];
  },
  detailed: boolean,
): Lines => {
  // An explicit user projection can succeed even when setup does not support it.
  const personalSubagent = (outcome: { readonly reasonCode?: string }) =>
    unit.artifact?.scope === "user" && outcome.reasonCode === "subagent-native-implementation";
  const outcomes = (unit.agentOutputStatuses ?? unit.artifact?.agentOutputStatuses ?? []).filter(
    (outcome) =>
      detailed ||
      personalSubagent(outcome) ||
      outcome.outcome === "failed" ||
      outcome.outcome === "blocked" ||
      outcome.outcome === "unsupported",
  );
  return [
    ...(unit.transitions ?? []).flatMap((change) => transitionDoc(change, unit, detailed)),
    ...(unit.artifact?.executionChanges ?? []).flatMap((change): Lines => [
      textFormat.fields({
        fields: [
          { label: change.name, value: change.source },
          {
            label: "Registrations",
            value: change.registrations
              .map((registration) => `${registration.target} (${registration.change})`)
              .join(PROSE_SEPARATOR),
          },
          { label: "Content", value: change.contentIdentity },
          {
            label: "Removed inputs",
            value:
              change.secretReferenceChanges.previous === "known"
                ? change.secretReferenceChanges.removed.join(PROSE_SEPARATOR) || "none"
                : "unknown, previous input requests unavailable",
          },
        ],
      }),
      ...change.details.map((detail) => textFormat.paragraph({ tone: "dim", text: detail })),
    ]),
    ...(unit.artifact?.embedded ?? []).flatMap((item) => [
      textFormat.paragraph({
        text:
          (item.previous === undefined ? "" : item.previous + " → ") +
          item.purl +
          " via " +
          item.key +
          ", content " +
          item.content,
      }),
      textFormat.paragraph({
        text:
          (item.path === "." ? "Whole package" : item.path) +
          " (" +
          item.entries +
          " entries, " +
          item.bytes +
          " bytes) → " +
          item.retained,
      }),
    ]),
    ...sourceSwitchChildren(unit.artifact),
    ...membershipChildren(unit.artifact),
    ...(unit.artifact?.retainedByPacks === undefined
      ? []
      : [textFormat.paragraph({ text: `Required by ${list(unit.artifact.retainedByPacks)}` })]),
    ...changelogPointer(unit.artifact),
    ...outcomes.map((outcome) =>
      textFormat.paragraph({
        tone:
          outcome.outcome === "failed" ||
          outcome.outcome === "blocked" ||
          outcome.outcome === "unsupported"
            ? "warn"
            : "dim",
        text: `${agentDisplayName(outcome.agentId)}: ${agentOutputStatusLabel(outcome.outcome)}${outcome.path === undefined ? "" : ` at ${outcome.path}`}${outcome.reason === undefined || (!personalSubagent(outcome) && (outcome.outcome === "projected" || outcome.outcome === "current")) ? "" : ` (${cellReason(outcome.reason)})`}`,
      }),
    ),
  ];
};

/** A producer's sentence set inside another line, without its closing stop. */
const cellReason = (reason: string): string => reason.trimEnd().replace(/\.$/, "");

const withChildren = (row: LedgerRow, children: Lines): LedgerRow =>
  children.length === 0 ? row : { ...row, children };

/**
 * How a unit settled, as its result row reads: the change it made as planned,
 * a state of its own, or — for a unit the operation stopped before — never
 * tried. A unit still in flight when a restoring operation stopped reads as
 * rolled back, because that is what became of it.
 */
type Settlement =
  | { readonly _tag: "changed"; readonly artifact: JobStepArtifact }
  | { readonly _tag: "not-applicable" }
  | { readonly _tag: "not-tried" }
  | { readonly _tag: "rolled-back-in-flight" }
  | { readonly _tag: "state"; readonly state: UnitState };

/**
 * What a row says for a unit the operation does not apply to, in the
 * operation's own verb: `not updated` tells a reader what did not happen,
 * where a category such as `not applicable` leaves them to guess why it
 * matters. The producer's reason says why.
 */
const notApplied = (presentation: OperationPresentation): string =>
  `not ${presentation.verb.past.toLowerCase()}`;

/** A unit the operation leaves alone because it does not apply to it. */
const inapplicable = (unit: UnitResult<unknown>): boolean =>
  unit.proposal === "not-applicable" && (unit.state === "ready" || unit.state === "skipped");

/** States whose unit did not settle as planned, so its message is the reason why. */
const UNSETTLED: ReadonlySet<UnitState> = new Set([
  "failed",
  "blocked",
  "interrupted",
  "rolled-back",
]);

/** Where a producer's sentence has already closed, so nothing is appended to it. */
const SENTENCE_END = /[.!?)]$/u;

/**
 * The producer's sentence without the category code a step failure appends to
 * it. The code belongs to the machine envelope, which carries it as a field;
 * in prose it reads as a fragment of the sentence before it.
 */
const producerReason = (unit: UnitResult<unknown>): string | undefined => {
  if (unit.message === undefined || unit.error === undefined) return unit.message;
  const code = ` (${unit.error.category})`;
  return unit.message.endsWith(code) ? unit.message.slice(0, -code.length) : unit.message;
};

/** Whether a settlement owes the reader a reason of its own. */
const owesReason = (settlement: Settlement): boolean =>
  settlement._tag === "not-tried" ||
  settlement._tag === "rolled-back-in-flight" ||
  (settlement._tag === "state" && UNSETTLED.has(settlement.state));

/**
 * The line beneath an unsettled row: why it did not settle, and — where the
 * units differ — what state it was left in. The producer's own sentence is
 * used where there is one; a unit the operation never reached says what
 * stopped it, and one whose producer said nothing says that, because a blank
 * line beneath a failed row reads as information that was lost.
 */
const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/**
 * A reason beneath a row names its own unit as `this extension`: the row
 * already says which unit it is, and two units that failed the same way then
 * read the same, so the ledger can say it once for both.
 */
const selfReferenced = (reason: string, label: string, noun: string): string => {
  // Only an identity a reader could not mistake for a word, such as
  // `@acme/skills/review`, and only whole, never a fragment of another name.
  if (!/[@/]/u.test(label)) return reason;
  const identity = `(?<![\\w@/.-])${escapeRegExp(label)}(?![\\w/-])`;
  return reason
    .replace(new RegExp(`(^|[.!?]\\s+)${identity}`, "gu"), `$1${capitalized(`this ${noun}`)}`)
    .replace(new RegExp(identity, "gu"), `this ${noun}`);
};

/**
 * A shared failure names every affected extension and installed version
 * under a single diagnosis. Rows carrying additional evidence stay intact. A reason only one row has stays beneath that row.
 */
const sharedReasons = (
  rows: ReadonlyArray<LedgerRow>,
  presentation: OperationPresentation,
): { readonly rows: ReadonlyArray<LedgerRow>; readonly conditions: ReadonlyArray<FormatLine> } => {
  const grouped = new Map<string, Array<LedgerRow>>();
  for (const row of rows) {
    if (
      row.children !== undefined ||
      typeof row.reason !== "string" ||
      (row.mark !== "failed" && row.mark !== "blocked")
    )
      continue;
    const key = `${row.mark}\u0000${row.reason}`;
    const group = grouped.get(key);
    if (group === undefined) grouped.set(key, [row]);
    else group.push(row);
  }
  const shared = [...grouped.values()].filter((group) => group.length > 1);
  if (shared.length === 0) return { rows, conditions: [] };
  const sharedRows = new Set(shared.flat());
  return {
    rows: rows.filter((row) => !sharedRows.has(row)),
    conditions: shared.map((group) => {
      const [first] = group;
      return conditionDoc({
        tone: first?.mark === "failed" ? "error" : "warn",
        title: `${count(group.length, presentation.subject.singular, presentation.subject.plural)} ${first?.mark === "failed" ? "failed" : "are blocked"}`,
        body: [
          // The reason names its unit as `this extension`; said for several,
          // it names each of them.
          typeof first?.reason === "string"
            ? first.reason
                .replaceAll(
                  `this ${presentation.subject.singular}`,
                  `each ${presentation.subject.singular}`,
                )
                .replaceAll(
                  capitalized(`this ${presentation.subject.singular}`),
                  capitalized(`each ${presentation.subject.singular}`),
                )
            : "",
        ],
        children: group.map((row) => {
          const name = plain(row.cells[0] ?? "");
          const version = row.cells[1] ?? "";
          return textFormat.paragraph({
            text: [
              { text: name, kind: "identifier" },
              ...(version === "" || version === ABSENT
                ? []
                : [
                    { text: " " },
                    ...(typeof version === "string" ? [{ text: version }] : version),
                  ]),
            ],
          });
        }),
      });
    }),
  };
};

const reasonOf = (
  unit: UnitResult<unknown>,
  settlement: Settlement,
  presentation: OperationPresentation,
  saidOnce: boolean,
): string | undefined => {
  if (!owesReason(settlement)) return undefined;
  const reason =
    settlement._tag === "not-tried"
      ? (unit.blocking?.detail ?? notTriedReason(presentation))
      : settlement._tag === "rolled-back-in-flight"
        ? INTERRUPTED_IN_FLIGHT
        : selfReferenced(
            producerReason(unit) ?? UNREPORTED_REASON,
            unitName(unit),
            presentation.subject.singular,
          );
  if (saidOnce || unit.disposition === undefined || reason.endsWith(disposition(unit.disposition)))
    return reason;
  // A producer's sentence already ends where it means to, so the settlement
  // follows it as a sentence of its own rather than as another clause.
  return SENTENCE_END.test(reason.trimEnd())
    ? `${reason} ${dispositionStatement(unit.disposition)}`
    : joined([reason, disposition(unit.disposition)]);
};

/**
 * The state every unsettled unit was left in, when they were all left in the
 * same one: a partial operation whose closures each rolled themselves back
 * says so once beneath its verdict rather than on every row.
 */
const sharedDisposition = (
  units: ReadonlyArray<UnitResult<unknown>>,
  mode: OperationResult<unknown>["mode"],
  presentation: OperationPresentation,
): string | undefined => {
  const unsettled = units.filter((unit) => owesReason(settlementOf(unit, mode)));
  if (unsettled.length < 2) return undefined;
  const dispositions = new Set(unsettled.map((unit) => unit.disposition));
  const [only] = dispositions;
  return dispositions.size === 1 && only !== undefined
    ? sharedDispositionStatement(presentation, only)
    : undefined;
};

const settlementOf = (
  unit: UnitResult<unknown>,
  mode: OperationResult<unknown>["mode"],
): Settlement => {
  if (unit.state === "committed" && unit.artifact !== undefined) {
    return { _tag: "changed", artifact: unit.artifact };
  }
  if (unit.state === "skipped" && unit.proposal === "not-applicable")
    return { _tag: "not-applicable" };
  // A unit an applying operation settled without running — it stopped, was
  // blocked, or was declined first — or one the interruption stopped before.
  if (
    (mode === "apply" && (unit.state === "planned" || unit.state === "ready")) ||
    (unit.state === "blocked" && unit.blocking?.class === "operation-aborted")
  ) {
    return { _tag: "not-tried" };
  }
  if (unit.state === "interrupted" && unit.disposition === "restored") {
    return { _tag: "rolled-back-in-flight" };
  }
  return { _tag: "state", state: unit.state };
};

/** Where the version and the detail sit in the columns plan and result ledgers share. */
const DETAIL_COLUMN = 3;

/**
 * The order a closure's members read in: what it adds, then what it changes,
 * each by name.
 */
const MEMBER_ORDER: ReadonlyArray<JobStepArtifact["change"]> = [
  "created",
  "updated",
  "removed",
  "unchanged",
];

/** Present the same closure beneath its parent in review and in the receipt. */
const withMemberRows = (
  row: LedgerRow,
  unit: UnitResult<unknown>,
  detailed: boolean,
  phase: "plan" | "result",
  saidOnce: SaidOnce,
  owners: Map<string, string>,
  marked: ReadonlySet<JobStepArtifact>,
): ReadonlyArray<LedgerRow> => {
  const rank = (member: ReturnType<typeof nestedMembers>[number]) =>
    MEMBER_ORDER.indexOf(member.changed ? member.artifact.change : "unchanged");
  const members = nestedMembers(unit)
    .filter((member) => detailed || member.changed)
    .sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
  if (members.length === 0) return [row];
  return [
    { ...row, cells: row.cells.map((cell, index) => (index === DETAIL_COLUMN ? "" : cell)) },
    ...members.map((member): LedgerRow => {
      const owner = owners.get(member.id);
      if (owner && member.changed) return sharedMember(member.label, owner);
      if (member.changed) owners.set(member.id, unit.label);
      const change = member.changed ? member.artifact.change : "unchanged";
      const action =
        phase === "plan"
          ? plannedArtifactChange(change)
          : change === "created"
            ? "installed"
            : artifactChange(change);
      return withChildren(
        {
          depth: 1,
          mark: artifactChangeMark(change),
          cells: [
            extensionName(member.label, "auto"),
            versionCell(member.artifact),
            marked.has(member.artifact) ? warnedAction(action) : action,
            detailCell(member.artifact, [], saidOnce),
          ],
        },
        member.changed ? changelogPointer(member.artifact) : [],
      );
    }),
  ];
};

/**
 * A unit's result row, followed by the rows of the members it settled. Where
 * the members have rows of their own, each names its own path, so the parent
 * row does not list them all again.
 */
const resultRows = (
  unit: UnitResult<unknown>,
  mode: OperationResult<unknown>["mode"],
  detailed: boolean,
  presentation: OperationPresentation,
  dispositionSaidOnce: boolean,
  saidOnce: SaidOnce = onEveryRow,
  owners = new Map<string, string>(),
  marked: ReadonlySet<JobStepArtifact> = new Set(),
): ReadonlyArray<LedgerRow> => {
  const settlement = settlementOf(unit, mode);
  if (settlement._tag === "changed" && settlement.artifact.packWithdrawal !== undefined)
    return withdrawalRows(settlement.artifact, true, detailed);
  const row = resultRow(
    unit,
    settlement,
    detailed,
    presentation,
    dispositionSaidOnce,
    saidOnce,
    marked,
  );
  return settlement._tag === "changed"
    ? withMemberRows(row, unit, detailed, "result", saidOnce, owners, marked)
    : [row];
};

/** The command names the user's action even when its artifact is a settings edit. */
const changeStatus = (
  change: JobStepArtifact["change"],
  artifact: JobStepArtifact | undefined,
  presentation: OperationPresentation,
  settled: boolean,
) => {
  const verb = presentation.verb.imperative;
  if (
    (verb === "uninstall" || verb === "remove") &&
    change === "updated" &&
    !artifact?.packMembership
  ) {
    return {
      mark: artifactChangeMark("removed"),
      word: artifact?.retainedByPacks
        ? settled
          ? "unregistered"
          : "unregister"
        : settled
          ? "removed"
          : "remove",
    };
  }
  const mark = artifactChangeMark(change);
  if (verb === "adopt" && change === "updated")
    return { mark, word: settled ? "adopted" : "adopt" };
  if (verb === "configure" && change === "created")
    return { mark, word: settled ? "configured" : "configure" };
  if (verb === "reinstall" && (change === "updated" || change === "created"))
    return { mark, word: settled ? "reinstalled" : "reinstall" };
  if (change === "created") {
    if (!settled && presentation.verb.create) return { mark, word: presentation.verb.create };
    if (settled && (verb === "install" || verb === "sync")) return { mark, word: "installed" };
  }
  return { mark, word: settled ? artifactChange(change) : plannedArtifactChange(change) };
};

const resultRow = (
  unit: UnitResult<unknown>,
  settlement: Settlement,
  detailed: boolean,
  presentation: OperationPresentation,
  dispositionSaidOnce: boolean,
  saidOnce: SaidOnce,
  marked: ReadonlySet<JobStepArtifact>,
): LedgerRow => {
  const name = nameCell(unit);
  const version = versionCell(unit.artifact);
  const row = ((): LedgerRow => {
    switch (settlement._tag) {
      case "changed": {
        const { mark, word } = changeStatus(
          settlement.artifact.change,
          settlement.artifact,
          presentation,
          true,
        );
        return {
          mark,
          cells: [
            name,
            version,
            marked.has(settlement.artifact) ? warnedAction(word) : word,
            detailCell(
              settlement.artifact,
              [unit.disposition === undefined ? undefined : disposition(unit.disposition)],
              saidOnce,
            ),
          ],
        };
      }
      case "not-applicable":
        return {
          mark: "info",
          cells: [name, version, statusWord(settlement, presentation), unit.message ?? ""],
        };
      case "not-tried":
        // Nothing happened to it, so there is nothing to detail; why it was
        // never reached is the reason line beneath it.
        return { mark: "not-tried", cells: [name, version, NOT_TRIED, ""] };
      case "rolled-back-in-flight":
        return { mark: "rolled-back", cells: [name, version, unitState("rolled-back"), ""] };
      case "state":
        return {
          mark: unitStateChange(settlement.state),
          cells: [
            name,
            version,
            unitState(settlement.state),
            // A unit that did not settle as planned says why, and what it was
            // left in, on its reason line, and wrote nothing a path could
            // point at; any other unit's message restates its status, except
            // where there is no artifact to describe it.
            UNSETTLED.has(settlement.state)
              ? ""
              : detailCell(unit.artifact, [
                  unit.artifact === undefined ? unit.message : undefined,
                  unit.disposition === undefined ? undefined : disposition(unit.disposition),
                ]),
          ],
        };
    }
  })();
  const reason = reasonOf(unit, settlement, presentation, dispositionSaidOnce);
  return withChildren(
    { ...row, ...(reason === undefined ? {} : { reason }) },
    rowChildren(unit, detailed),
  );
};

const planStatus = (
  unit: UnitResult<unknown>,
  presentation: OperationPresentation,
): { readonly mark: LedgerRow["mark"]; readonly word: string } => {
  if (unit.state === "blocked" || unit.state === "failed")
    return { mark: unitStateChange(unit.state), word: unitState(unit.state) };
  const proposal = unit.proposal ?? "unknown";
  switch (proposal) {
    case "unknown":
      return { mark: "info", word: "unknown" };
    case "not-applicable":
      return { mark: "info", word: notApplied(presentation) };
    case "skipped":
      return { mark: unitStateChange("skipped"), word: unitState("skipped") };
    default:
      return changeStatus(proposal, unit.artifact, presentation, false);
  }
};

const sharedSkillPaths = (units: ReadonlyArray<UnitResult<unknown>>) => {
  if (
    units.length < 2 ||
    !units.every(
      (unit) =>
        unit.state === "ready" && unit.proposal === "created" && unit.label.startsWith("skills/"),
    )
  )
    return [];
  const names = units.map((unit) => unit.label.slice("skills/".length));
  const paths: string[] = [];
  for (const [index, unit] of units.entries()) {
    if (!unit.artifact) return [];
    const targets = artifactTargetPaths(unit.artifact);
    if (!targets.every((path) => path.endsWith("/" + names[index]))) return [];
    paths.push(...targets);
  }
  const destinations = installationPaths(names, paths);
  return destinations.length < new Set(paths).size ? destinations : [];
};

const planRows = (
  unit: UnitResult<unknown>,
  presentation: OperationPresentation,
  detailed: boolean,
  destinations: ReadonlyArray<string>,
  owners: Map<string, string>,
  marked: ReadonlySet<JobStepArtifact>,
): ReadonlyArray<LedgerRow> => {
  const { artifact } = unit;
  const changing = unit.state === "ready" && proposesChange(unit.proposal);
  if (changing && artifact?.packWithdrawal !== undefined)
    return withdrawalRows(artifact, false, detailed);
  const { mark, word } = planStatus(unit, presentation);
  const reason =
    unit.state === "blocked" || unit.state === "failed"
      ? producerReason(unit)
      : unit.warnings?.length
        ? "See warning below"
        : undefined;
  const row = withChildren(
    {
      mark,
      cells: [
        nameCell(unit),
        versionCell(artifact),
        artifact !== undefined && marked.has(artifact) ? warnedAction(word) : word,
        detailCell(
          artifact,
          [artifact === undefined && unit.state === "ready" ? unit.message : undefined],
          !detailed && artifact?.retainedByPacks !== undefined
            ? "omit"
            : // An update rewrites files a reader already has; how much it
              // writes is the news, and verbose level names where.
              !detailed &&
                changing &&
                reason === undefined &&
                presentation.verb.imperative === "update"
              ? "size"
              : !detailed && changing && artifact !== undefined && reason === undefined
                ? (path) =>
                    (destinations.some((directory) => path.startsWith(directory)) ||
                      (presentation.verb.imperative === "sync" &&
                        path.startsWith("agent_extensions/") &&
                        !artifact.targets?.length)) &&
                    !regionModified(artifact, path) &&
                    !artifact.targets?.some(
                      (target) => target.path === path && target.lastWrite === "modified",
                    )
                : onEveryRow,
        ),
      ],
      ...(reason === undefined ? {} : { reason }),
    },
    rowChildren(unit, detailed),
  );
  return changing
    ? withMemberRows(row, unit, detailed, "plan", detailed ? onEveryRow : "size", owners, marked)
    : [row];
};

/**
 * Where no gate opens, the only place a reader learns the details are one flag
 * away. Width no longer hides anything, so the hint is stated only where
 * verbose genuinely shows a row something normal level leaves out.
 */
const DETAIL_HINT = VERBOSE_DETAILS_HINT;

const detailAwaitsVerbose = (
  units: ReadonlyArray<{
    readonly artifact?: JobStepArtifact;
    readonly agentOutputStatuses?: UnitResult<unknown>["agentOutputStatuses"];
  }>,
): boolean =>
  units.some(
    (unit) =>
      unit.artifact?.packWithdrawal !== undefined ||
      rowChildren(unit, true).length > rowChildren(unit, false).length,
  );

/**
 * The units an operation never reached, counted on one line. Where another
 * row already says what stopped the operation, each of them would only repeat
 * that they were not reached, and their names matter only to a reader who
 * asked for them.
 */
const untriedFold = (presentation: OperationPresentation, untried: number): LedgerFold => ({
  hint: VERBOSE_LIST_HINT,
  mark: "not-tried",
  count: untried,
  noun: `${subjectNoun(presentation, untried)} ${NOT_TRIED}`,
});

/** Name small groups directly. Larger groups can be listed with --verbose. */
const inapplicableNotes = (
  units: ReadonlyArray<UnitResult<unknown>>,
  presentation: OperationPresentation,
): Lines => {
  const byReason = new Map<string, Array<string>>();
  for (const unit of units) {
    const reason = unit.message === undefined ? "" : cellReason(unit.message);
    const names = byReason.get(reason) ?? [];
    names.push(unitName(unit));
    byReason.set(reason, names);
  }
  return [...byReason].map(([reason, names]) =>
    conditionDoc({
      tone: "info",
      title: `${String(names.length)} ${subjectNoun(presentation, names.length)} ${notApplied(presentation)}`,
      body: [
        names.length <= 3 ? names.sort((a, b) => a.localeCompare(b)).join(", ") : VERBOSE_LIST_HINT,
        ...(reason === "" ? [] : [reason]),
      ],
    }),
  );
};

const foldedLedger = (
  columns: ReadonlyArray<LedgerColumn>,
  rows: ReadonlyArray<LedgerRow>,
  folds: ReadonlyArray<LedgerFold>,
): Lines =>
  rows.length === 0 && folds.length === 0 ? [] : [textFormat.ledger({ columns, rows, folds })];

const headlineTone = (outcome: ReturnType<typeof deriveOperationOutcome>): Tone => {
  switch (outcome) {
    case "previewed":
      return "info";
    case "applied":
    case "no-op":
      return "ok";
    case "partial":
    case "blocked":
    case "cancelled":
      return "warn";
    case "failed":
    case "interrupted":
      return "error";
  }
};

/**
 * Warnings the operation reported, grouped by what they say and naming the
 * units they are about. A unit that did not settle as planned is not named:
 * its reason states what became of it, and an annotation on work that did not
 * happen reads as a claim about work that did.
 */
const groupedWarnings = (
  units: ReadonlyArray<UnitResult<unknown>>,
  workspace: WorkspaceScoping | undefined,
  quiet = false,
): ReadonlyArray<FormatLine> => {
  const deprecated = new Map<string, Exclude<OperationWarning, string>>();
  const groups = new Map<string, Array<string>>();
  for (const unit of units) {
    for (const warning of unit.warnings ?? []) {
      if (typeof warning !== "string") {
        deprecated.set(warning.extensionRef, warning);
        continue;
      }
      const labels = groups.get(warning) ?? [];
      labels.push(unitName(unit));
      groups.set(warning, labels);
    }
  }
  const warnings: Array<FormatLine> = [];
  if (deprecated.size > 0) {
    warnings.push(
      conditionDoc({
        tone: "warn",
        title: count(deprecated.size, "deprecated extension"),
        children: [
          textFormat.entries(
            [...deprecated.values()].map(({ extensionRef, deprecation }): Lines => {
              const replacement = deprecation.replacement;
              const available = replacement?.status === "available";
              const migrate =
                deprecation.reason === "obsolete" ||
                (deprecation.reason === "superseded" && available);
              const target = available
                ? `use ${replacement.fqn}`
                : replacement === undefined
                  ? deprecation.reason
                  : `replacement ${replacement.fqn ?? ""} unavailable`.replace("  ", " ");
              const action = renderCommandInvocation(
                commandForScope(
                  {
                    command: [migrate ? "migrate" : "view"],
                    arguments: [
                      recoverySwitch("--preview", migrate),
                      recoveryPositional(publicRecoveryValue(extensionRef)),
                    ],
                  },
                  workspace?.scope ?? "project",
                  workspace?.routes ?? NO_SCOPED_ROUTES,
                  workspace?.directory,
                ),
              );
              if (action === undefined)
                return [textFormat.paragraph({ text: `${extensionRef}, ${target}` })];
              if (quiet)
                return [textFormat.summary({ parts: factParts([target, invocation(action)]) })];
              return [
                textFormat.paragraph({ text: `${extensionRef}, ${target}` }),
                ...(deprecation.message === undefined
                  ? []
                  : [textFormat.paragraph({ text: deprecation.message })]),
                textFormat.paragraph({ text: invocation(action) }),
              ];
            }),
          ),
        ],
      }),
    );
  }
  for (const [warning, labels] of groups) {
    warnings.push(conditionDoc({ tone: "warn", title: warning, body: [labels.join(", ")] }));
  }
  return warnings;
};

const referenceOf = (unit: UnitResult<unknown>): ReadonlyArray<JobStepArtifactReference> =>
  (unit.artifact?.references ?? []).filter((reference) => reference.state !== "absent");

/**
 * What the operation left alone: paths it observed but does not own, so a
 * reader is not left wondering why they survived. They are the operation's
 * context, not its units, so they follow the ledger as a callout.
 */
const untouchedPaths = (
  units: ReadonlyArray<UnitResult<unknown>>,
  mode: "preview" | "apply",
  home?: string,
): ReadonlyArray<FormatLine> => {
  const references = units.flatMap(referenceOf);
  return (["retained", "unknown"] as const).flatMap((state) => {
    const items = references.filter((reference) => reference.state === state);
    if (items.length === 0) return [];
    const [first] = items;
    const sharedReason =
      items.length > 1 && items.every((item) => item.reason === first?.reason)
        ? first?.reason
        : undefined;
    return [
      textFormat.callout({
        tone: state === "retained" ? "info" : "warn",
        title:
          state === "unknown"
            ? "Unverified locations"
            : mode === "preview"
              ? `AXM would leave ${count(items.length, "existing item")} unchanged`
              : `${count(items.length, "existing item")} ${items.length === 1 ? "was" : "were"} left unchanged`,
        children:
          sharedReason === undefined
            ? items.map((reference) =>
                textFormat.paragraph({
                  tone: "dim",
                  text: [
                    pathSpan(reference.path, home),
                    { text: `${PROSE_SEPARATOR}${reference.reason}` },
                  ],
                }),
              )
            : [
                textFormat.paragraph({
                  text: items.flatMap((item, index) => [
                    ...(index === 0 ? [] : [{ text: PROSE_SEPARATOR }]),
                    pathSpan(item.path, home),
                  ]),
                }),
                textFormat.paragraph({ tone: "dim", text: sharedReason }),
              ],
      }),
    ];
  });
};

const agentCoverage = (units: ReadonlyArray<UnitResult<unknown>>): ReadonlyArray<string> => [
  ...new Set(
    units.flatMap((unit) =>
      unit.state === "committed" || unit.state === "unchanged" ? (unit.artifact?.agents ?? []) : [],
    ),
  ),
];

export interface AgentCoverageSummary {
  readonly agents: ReadonlyArray<string>;
  readonly scope: "project" | "user";
}

export const operationAgentCoverage = (
  operationResult: OperationResult<unknown>,
): AgentCoverageSummary | undefined => {
  const agents = agentCoverage(operationResult.units);
  const scope = operationResult.units.find(
    (unit) =>
      (unit.state === "committed" || unit.state === "unchanged") &&
      unit.artifact?.agents !== undefined,
  )?.artifact?.scope;
  return scope === undefined ? undefined : { agents, scope };
};

export const agentDisplayName = (id: string): string =>
  isConfigurableAgentId(id) ? AGENT_DESCRIPTORS[id].name : id;

/** Collapse only a complete set of identical placements. A renamed skill or
 * an exceptional placement still needs its exact destination. */
export const installationPaths = (
  names: ReadonlyArray<string>,
  paths: ReadonlyArray<string>,
): ReadonlyArray<string> => {
  const unique = new Set(paths);
  if (unique.size === 0) return [];
  const directories = new Set([...unique].map((path) => path.slice(0, path.lastIndexOf("/") + 1)));
  const shared =
    names.length > 1 &&
    directories.size * names.length === unique.size &&
    [...directories].every(
      (dir) => dir.length > 0 && names.every((name) => unique.has(dir + name)),
    );
  return [...(shared ? directories : unique)];
};

export const installDestinations = (
  names: ReadonlyArray<string>,
  paths: ReadonlyArray<string>,
): Lines => {
  const destinations = installationPaths(names, paths);
  if (destinations.length === 0) return [];
  return [
    (style, indent) =>
      style.interactive
        ? destinations.flatMap((path) =>
            textFormat.paragraph({ tone: "dim", inset: "line", text: [pathSpan(path)] })(
              style,
              indent,
            ),
          )
        : textFormat.paragraph({ tone: "dim", text: `In ${list(destinations)}` })(style, indent),
  ];
};

/** Summarize only destinations shared by all the newly delivered skills. */
const skillPlacement = (
  units: ReadonlyArray<UnitResult<unknown>>,
  rows: ReadonlyArray<LedgerRow>,
  locations: ReadonlyArray<NativeLocationOutcome>,
  limited: ReadonlyArray<string>,
) => {
  const agents = units[0]?.artifact?.agents;
  if (!agents || units.length === 0 || rows.length !== units.length || locations.length === 0)
    return undefined;
  if (
    !locations.every(
      (location) =>
        location.state === "created" &&
        location.address.kind === "entry" &&
        !location.availability.some((entry) => entry.state === "unavailable"),
    )
  )
    return undefined;
  const delivered = agents.filter(
    (id) =>
      !limited.includes(id) &&
      locations.some((location) => location.configuredConsumers.includes(id)),
  );
  if (delivered.length !== agents.length) return undefined;
  const atDestination = nativeLocationPath(locations);
  const names: string[] = [];
  for (const [index, unit] of units.entries()) {
    const row = rows[index];
    const artifact = unit.artifact;
    const unsupported = (unit.agentOutputStatuses ?? artifact?.agentOutputStatuses ?? []).filter(
      (agent) => agent.outcome === "unsupported",
    );
    if (
      unit.state !== "committed" ||
      !unit.label.startsWith("skills/") ||
      !artifact?.agents ||
      artifact.agents.length !== agents.length ||
      !artifact.agents.every((id) => agents.includes(id)) ||
      row?.mark !== "create" ||
      row.cells[DETAIL_COLUMN] !== "" ||
      row.reason !== undefined ||
      (row.children?.length ?? 0) !== unsupported.length ||
      unsupported.length !== limited.length ||
      !artifactTargetPaths(artifact).every(atDestination)
    )
      return undefined;
    names.push(unit.label.slice("skills/".length));
  }
  const subject = count(names.length, "skill");
  const audience =
    limited.length > 0
      ? `${String(delivered.length)} of ${count(delivered.length + limited.length, "configured agent")}`
      : list(delivered.map(agentDisplayName));
  const destinations = units.flatMap((unit) =>
    unit.artifact ? artifactTargetPaths(unit.artifact) : [],
  );
  return {
    claim: `Installed ${subject} ${delivered.length ? `for ${audience}` : "in the workspace"}`,
    body: [
      ...(limited.length > 0
        ? [
            ...(delivered.length
              ? [textFormat.headline({ tone: "ok", text: list(delivered.map(agentDisplayName)) })]
              : []),
            textFormat.headline({
              tone: "warn",
              text: `${list(limited.map(agentDisplayName))} unavailable for ${units[0]?.artifact?.scope} skills`,
            }),
          ]
        : []),
      ...installDestinations(names, destinations),
    ],
  };
};

/** The word a result row's status column says for a unit, whatever its settlement. */
const statusWord = (settlement: Settlement, presentation: OperationPresentation): string => {
  switch (settlement._tag) {
    case "changed":
      // The row says what the change was, so the tally that counts the row
      // says the same: a verdict reading `5 changed` over five rows reading
      // `updated` asks a reader to work out that they are the same five.
      return artifactChange(settlement.artifact.change);
    case "not-applicable":
      return notApplied(presentation);
    case "not-tried":
      return NOT_TRIED;
    case "rolled-back-in-flight":
      return unitState("rolled-back");
    case "state":
      return unitState(settlement.state);
  }
};

/** The settlements a verdict's aside counts, in the order it names them. */
const tallied = (presentation: OperationPresentation): ReadonlyArray<string> => [
  artifactChange("created"),
  artifactChange("updated"),
  artifactChange("removed"),
  unitState("committed"),
  unitState("failed"),
  unitState("blocked"),
  unitState("rolled-back"),
  NOT_TRIED,
  unitState("unchanged"),
  unitState("skipped"),
  notApplied(presentation),
  unitState("planned"),
  unitState("ready"),
  unitState("cancelled"),
  unitState("interrupted"),
];

/**
 * The counts a verdict carries as its aside — how much, never what happened
 * — tallied the way the rows read, so a unit the operation stopped before
 * counts as not tried rather than blocked. A unit a fold line beneath the
 * ledger already counts is not counted again. An outcome that exits non-zero
 * adds the exit code a script will see.
 */
const verdictAside = (
  units: ReadonlyArray<UnitResult<unknown>>,
  mode: "preview" | "apply",
  outcome: ReturnType<typeof deriveOperationOutcome>,
  exitCode: number,
  presentation: OperationPresentation,
  folded: (unit: UnitResult<unknown>) => boolean,
): ReadonlyArray<string> => {
  const tallies = new Map<string, number>();
  for (const unit of units) {
    // The successful headline already counts each commit.
    if ((outcome === "applied" && unit.state === "committed") || folded(unit)) continue;
    const word = statusWord(settlementOf(unit, mode), presentation);
    tallies.set(word, (tallies.get(word) ?? 0) + 1);
  }
  return [
    ...tallied(presentation).map((word) => {
      const value = tallies.get(word);
      return value === undefined ? undefined : `${String(value)} ${word}`;
    }),
    mode === "preview" ? NO_CHANGES_MADE : undefined,
    exitCode === 0 ? undefined : exitPhrase(exitCode),
  ].filter((part): part is string => part !== undefined);
};

/**
 * The units of a settled operation that did not settle as planned, in ledger
 * order. An adapter reads them to offer a recovery that fits what actually
 * happened, rather than the same suggestion whatever the outcome.
 */
export const unsettledUnits = (
  operationResult: OperationResult<unknown>,
): ReadonlyArray<UnitResult<unknown>> =>
  operationResult.units.filter((unit) => owesReason(settlementOf(unit, operationResult.mode)));

/**
 * What the operation left the units it reached without settling in, where
 * that is known for each of them and none kept partial work: `restored` when
 * any was rolled back, `untouched` when none had changed anything.
 */
const leftAsItWas = (
  units: ReadonlyArray<UnitResult<unknown>>,
  mode: OperationResult<unknown>["mode"],
): "restored" | "untouched" | undefined => {
  const reached = units.filter((unit) => {
    const settlement = settlementOf(unit, mode);
    return settlement._tag !== "not-tried" && owesReason(settlement);
  });
  if (
    reached.length === 0 ||
    !reached.every((unit) => unit.disposition === "restored" || unit.disposition === "untouched")
  ) {
    return undefined;
  }
  return reached.some((unit) => unit.disposition === "restored") ? "restored" : "untouched";
};

/**
 * What a failure that changed nothing left behind, or undefined where it
 * committed something or the state of a unit it reached is not known. Its
 * verdict then says nothing changed, so it counts no units it did not change.
 */
const unchangedByFailure = (
  units: ReadonlyArray<UnitResult<unknown>>,
  mode: OperationResult<unknown>["mode"],
  outcome: ReturnType<typeof deriveOperationOutcome>,
): "restored" | "untouched" | undefined =>
  outcome !== "failed" || units.some((unit) => unit.state === "committed")
    ? undefined
    : leftAsItWas(units, mode);

/**
 * Where the title line says the command acts and which agents it covers: the
 * scope and agents of every unit the operation planned, whether or not it
 * settled, because they describe the command rather than its outcome.
 */
const titleCoverage = (
  units: ReadonlyArray<{ readonly artifact?: JobStepArtifact }>,
): { readonly scope?: "project" | "user"; readonly agents?: ReadonlyArray<string> } => {
  const scope = units.find((unit) => unit.artifact !== undefined)?.artifact?.scope;
  const agents = [...new Set(units.flatMap((unit) => unit.artifact?.agents ?? []))].map(
    agentDisplayName,
  );
  return {
    ...(scope === undefined ? {} : { scope }),
    ...(agents.length === 0 ? {} : { agents }),
  };
};

/** The command owns the request to reacquire. Equal versions alone do not establish it. */
const reviewPresentation = (
  presentation: OperationPresentation,
  invocation?: CommandInvocation,
): OperationPresentation => {
  return presentation.verb.imperative === "update" &&
    invocation?.arguments.some(
      (arg) => arg._tag === "Switch" && arg.flag === "--reinstall" && arg.enabled,
    )
    ? {
        ...presentation,
        verb: {
          ...presentation.verb,
          imperative: "reinstall",
          past: "Reinstalled",
          gerund: "Reinstalling",
        },
      }
    : presentation;
};

/**
 * Whether a preview found changes that applying would make: a unit ready to
 * change, and nothing blocked or failed that would stop the apply.
 */
export const previewApplies = (operationResult: OperationResult<unknown>): boolean =>
  operationResult.mode === "preview" &&
  operationResult.units.some((unit) => unit.state === "ready" && proposesChange(unit.proposal)) &&
  !operationResult.units.some((unit) => unit.state === "blocked" || unit.state === "failed") &&
  !(operationResult.riskConditions ?? []).some((risk) => risk.level === "blocked");

export interface OperationDocOptions {
  readonly invocation?: CommandInvocation;
  readonly verbosity: VerbosityLevel;
  readonly message?: string;
  /**
   * The operation's one composed `Next` list, as the emit boundary folded and
   * scoped it for every channel; the view adds nothing to it.
   */
  readonly suggestions?: ReadonlyArray<SuggestedAction>;
  /** Inline recovery commands target the same workspace as Next. */
  readonly workspace?: WorkspaceScoping;
  /**
   * Conditions the operation reports after its ledger, such as a release-age
   * decision. Recovery actions follow them.
   */
  readonly callouts?: ReadonlyArray<FormatLine>;
  /** The project directory's name, which the title line says the command acted in. */
  readonly project?: string;
  /** The user's home directory, under which paths read from `~`. */
  readonly home?: string;
}

export const operationDoc = (
  operationResult: OperationResult<unknown>,
  options: OperationDocOptions,
): Lines => {
  const outcome = deriveOperationOutcome(operationResult);
  const { detailed, quiet } = ledgerViewPolicy(options.verbosity);
  const { marked, represented } = releaseAgeRows(operationResult);
  const callouts = [
    ...releaseAgeDoc(options.invocation, releaseAgeResultFields(operationResult), {
      detailed,
      ...(!quiet ? { represented } : {}),
    }),
    ...(options.callouts ?? []),
  ];
  // The candidate ledger was presented before approval. Here only report
  // additional evidence and the outcome of any requested drift check.
  if (outcome === "previewed") {
    const retained = operationResult.units.some(
      (unit) => unit.artifact?.retainedByPacks !== undefined,
    );
    const diverged = operationResult.divergence === true;
    const obstructed = operationResult.units.some(
      (unit) => unit.state === "blocked" || unit.state === "failed",
    );
    return [
      ...(diverged
        ? verdictDoc({
            ledger: false,
            tone: "warn",
            verdict: fragment(options.message ?? "Preview found changes"),
            aside: [exitPhrase(operationExitCode(operationResult, outcome))],
          })
        : []),
      ...callouts,
      ...(retained && !ledgerViewPolicy(options.verbosity).detailed
        ? [textFormat.paragraph({ tone: "dim", text: DETAIL_HINT })]
        : []),
      ...(retained || diverged || obstructed || previewApplies(operationResult)
        ? suggestionsDoc(options.suggestions)
        : []),
    ];
  }
  const counts = countUnitStates(operationResult.units);
  const presentation = reviewPresentation(
    operationResult.presentation ?? defaultOperationPresentation,
    options.invocation,
  );
  const unchanged = unchangedByFailure(operationResult.units, operationResult.mode, outcome);
  const members = changedMemberCount(operationResult.units, "committed");
  const specificClaim =
    outcome === "applied" || outcome === "no-op"
      ? packClaim(presentation, operationResult.units, "settled", {
          direct: counts.committed,
          members,
        })
      : undefined;
  const verdict: VerdictPhrase =
    options.message !== undefined
      ? { claim: fragment(options.message) }
      : specificClaim !== undefined
        ? { claim: specificClaim }
        : unchanged === "restored"
          ? rolledBackVerdict(presentation)
          : unchanged === "untouched"
            ? { claim: nothingChangedVerdict(presentation) }
            : outcome === "interrupted" && operationResult.interruption !== undefined
              ? interruptionPhrase(
                  operationResult.interruption.signal,
                  operationResult.interruption.disposition,
                )
              : outcomeHeadline(presentation, outcome, counts);
  // Declining ends the review before any write. There is no native result to inspect.
  if (operationResult.declined && !detailed && presentation.verb.imperative === "migrate") {
    return verdictDoc({
      ledger: false,
      tone: headlineTone(outcome),
      verdict: verdict.claim,
      aside: verdictFacts(verdict, []),
    });
  }
  const compact =
    !detailed && ["update", "install", "reinstall"].includes(presentation.verb.imperative);
  const exceptions = (unit: UnitResult<unknown>) =>
    (unit.agentOutputStatuses ?? unit.artifact?.agentOutputStatuses ?? []).filter(
      ({ outcome }) => outcome === "failed" || outcome === "blocked" || outcome === "unsupported",
    );
  const nativeLocations = operationNativeLocations(operationResult);
  const limitedAgents = [
    ...new Set([
      ...operationResult.units.flatMap((unit) => exceptions(unit).map((item) => item.agentId)),
      ...nativeLocations
        .filter((location) => location.state !== "removed")
        .flatMap((location) =>
          location.availability
            .filter((entry) => entry.state === "unavailable")
            .map((entry) => entry.agentId),
        ),
    ]),
  ];
  const needsAttention = (unit: UnitResult<unknown>) =>
    unit.artifact?.retainedByPacks !== undefined || exceptions(unit).length > 0;
  // Units the operation does not apply to are counted beneath the ledger with
  // their reason, and listed only for a reader who asked for every row.
  const folded = (unit: UnitResult<unknown>) =>
    !detailed && !quiet && unit.state === "skipped" && inapplicable(unit);
  const secondary = (unit: UnitResult<unknown>) =>
    (unit.state === "unchanged" || unit.state === "skipped") && !needsAttention(unit);
  const visible = operationResult.units.filter(
    (unit) =>
      detailed ||
      needsAttention(unit) ||
      (unit.state !== "unchanged" &&
        unit.state !== "skipped" &&
        (!quiet || unit.state !== "committed" || outcome === "interrupted")),
  );
  const coverage = operationAgentCoverage(operationResult);
  // Where every unsettled unit was left in the same state, the verdict says so
  // once; where they differ, each row says it for itself.
  const settledAlike = sharedDisposition(operationResult.units, operationResult.mode, presentation);
  // The operation-level failure is the first failed unit's own sentence, so
  // where a row already states it the verdict does not say it again.
  const failureReason = operationResult.blocking?.detail ?? operationResult.failure?.detail;
  const failureRepeatsARow =
    failureReason !== undefined &&
    visible.some(
      (unit) =>
        owesReason(settlementOf(unit, operationResult.mode)) &&
        (unit.message === failureReason || producerReason(unit) === failureReason),
    );
  const verdictReason = failureRepeatsARow ? undefined : failureReason;
  // A verdict that says nothing changed, or that the changes were rolled
  // back, already states what every row it covers was left in, so no row
  // says it again.
  const verdictSaysRestored =
    unchanged !== undefined ||
    (outcome === "interrupted" &&
      operationResult.interruption?.disposition === "restored" &&
      leftAsItWas(operationResult.units, operationResult.mode) === "restored");
  const dispositionSaidOnce =
    verdictSaysRestored ||
    (settledAlike !== undefined &&
      operationResult.blocking === undefined &&
      verdictReason === undefined);
  // A reader who asked for detail gets every location with its state on a
  // line of its own, so only the plain view gathers destinations off the rows.
  const atDestination = nativeLocationPath(nativeLocations);
  const saidOnce =
    quiet ||
    (compact &&
      (nativeLocations.length > 0 || presentation.verb.imperative !== "install" || members > 0))
      ? "omit"
      : detailed
        ? onEveryRow
        : atDestination;
  // Where a row already says what stopped the operation, or the operation was
  // interrupted, the units it never reached are counted rather than listed.
  const stopExplained =
    operationResult.interruption !== undefined ||
    visible.some((unit) => {
      const settlement = settlementOf(unit, operationResult.mode);
      return settlement._tag !== "not-tried" && owesReason(settlement);
    });
  const untried =
    detailed || !stopExplained
      ? []
      : visible.filter((unit) => settlementOf(unit, operationResult.mode)._tag === "not-tried");
  const active = visible.filter((unit) => !untried.includes(unit));
  const owners = new Map<string, string>();
  const shared = sharedReasons(
    active
      .filter((unit) => !secondary(unit))
      .sort(
        (a, b) =>
          Number(owesReason(settlementOf(b, operationResult.mode))) -
          Number(owesReason(settlementOf(a, operationResult.mode))),
      )
      .flatMap((unit) => ledgerUnits(presentation, unit))
      .flatMap((unit) =>
        resultRows(
          unit,
          operationResult.mode,
          detailed,
          presentation,
          dispositionSaidOnce,
          saidOnce,
          owners,
          marked,
        ),
      ),
    presentation,
  );
  const columns = ledgerColumns(presentation, "Status");
  const nameRemaining = outcome === "interrupted" && untried.length > 0 && untried.length <= 4;
  // When all remaining names also identify unverified destinations, that
  // callout can name them once alongside the reason.
  const namedByLocation = untried.every((unit) =>
    referenceOf(unit).some((ref) => ref.state === "unknown" && ref.path === unitName(unit)),
  );
  const ledger = [
    ...foldedLedger(
      columns,
      shared.rows,
      untried.length === 0 || nameRemaining ? [] : [untriedFold(presentation, untried.length)],
    ),
    ...inapplicableNotes(operationResult.units.filter(folded), presentation),
    ...(nameRemaining && !namedByLocation
      ? [
          textFormat.callout({
            tone: "info",
            title: "Not applied",
            children: untried.map((unit) => textFormat.paragraph({ text: nameCell(unit) })),
          }),
        ]
      : []),
  ];
  const extraRows = detailed
    ? (["unchanged", "skipped"] as const).flatMap((state) => {
        const rows = active
          .filter((unit) => secondary(unit) && unit.state === state)
          .flatMap((unit) =>
            resultRows(
              unit,
              operationResult.mode,
              detailed,
              presentation,
              dispositionSaidOnce,
              saidOnce,
            ),
          );
        return rows.length === 0
          ? []
          : [
              textFormat.captioned(
                textFormat.headline({ tone: "dim", text: capitalized(unitState(state)) }),
                [textFormat.ledger({ columns, rows })],
              ),
            ];
      })
    : [];
  const aside = verdictAside(
    operationResult.units,
    operationResult.mode,
    outcome,
    operationExitCode(operationResult, outcome),
    presentation,
    folded,
  );

  const where = titleCoverage(operationResult.units);
  const context =
    quiet || ledger.length === 0
      ? []
      : [
          ...(where.scope === undefined || (compact && where.scope === "project")
            ? []
            : [scopePhrase(where.scope, options.project)]),
          ...(where.agents === undefined || compact ? [] : [`for ${list(where.agents)}`]),
        ];
  const placement =
    !quiet &&
    compact &&
    outcome === "applied" &&
    presentation.verb.imperative === "install" &&
    options.message === undefined &&
    members === 0
      ? skillPlacement(visible, shared.rows, nativeLocations, limitedAgents)
      : undefined;
  // Shared placements already name their destinations. Keep the observed native
  // paths for other changes, even when compact rows omit storage details.
  const destinations =
    quiet || detailed || placement !== undefined
      ? []
      : [
          ...new Set(
            visible.flatMap((unit) => {
              const settlement = settlementOf(unit, operationResult.mode);
              return settlement._tag === "changed"
                ? artifactTargetPaths(settlement.artifact).filter(atDestination)
                : [];
            }),
          ),
        ];
  const manualActions =
    quiet ||
    operationResult.mode !== "apply" ||
    !["install", "enable", "configure"].includes(presentation.verb.imperative)
      ? []
      : [
          ...new Set(
            visible.flatMap((unit) =>
              unit.state !== "committed"
                ? []
                : (unit.agentOutputStatuses ?? unit.artifact?.agentOutputStatuses ?? []).flatMap(
                    (agent) => (agent.outcome === "current" ? (agent.manualActions ?? []) : []),
                  ),
            ),
          ),
        ];
  const recoveries = operationResult.recovery?.entries ?? [];
  const details = {
    body: [
      ...shared.conditions,
      ...ledger,
      ...(placement?.body ?? []),
      ...nativeLocationsDoc(
        nativeLocations,
        detailed,
        operationResult.mode === "preview",
        destinations,
        operationResult.units
          .flatMap((unit) => ledgerUnits(presentation, unit))
          .every(explainsRetention),
      ),
      ...manualActions.map((text) => textFormat.paragraph({ text })),
    ],
    conditions: [
      ...groupedWarnings(
        operationResult.units.filter(
          (unit) => !owesReason(settlementOf(unit, operationResult.mode)),
        ),
        options.workspace,
        quiet,
      ),
      ...untouchedPaths(operationResult.units, operationResult.mode, options.home),
      ...callouts,
      ...(recoveries.length === 0
        ? []
        : [
            conditionDoc({
              tone: "warn",
              title: `AXM preserved ${count(recoveries.length, "original file")}`,
              children: [
                textFormat.fields({
                  fields: recoveries.map((entry) => ({
                    label: [pathSpan(redactCredentialText(entry.originalPath), options.home)],
                    value: [pathSpan(redactCredentialText(entry.recoveryPath), options.home)],
                  })),
                }),
              ],
            }),
          ]),
      ...(coverage === undefined || coverage.agents.length > 0
        ? []
        : [
            conditionDoc({
              tone: "warn",
              title:
                operationResult.mode === "preview"
                  ? "No coding agents would receive this change"
                  : "No coding agents received this change",
              body: [
                [
                  { text: "Run " },
                  ...invocation(
                    renderCommandInvocation(
                      commandForScope(
                        {
                          command: ["agents", "add"],
                          arguments: [{ _tag: "Switch", flag: "--detected", enabled: true }],
                        },
                        coverage.scope,
                        options.workspace?.routes ?? NO_SCOPED_ROUTES,
                        options.workspace?.directory,
                      ),
                    ) ?? "axm agents add --detected",
                  ),
                  { text: ", then run this command again." },
                ],
              ],
            }),
          ]),
    ],
  };
  return operationResultDoc({
    verdictFirst: true,
    ...details,
    verdict: verdictDoc({
      ledger: ledger.length > 0,
      tone:
        limitedAgents.length > 0 && headlineTone(outcome) === "ok" ? "warn" : headlineTone(outcome),
      verdict: placement?.claim ?? verdict.claim,
      aside: verdictFacts(
        outcome === "interrupted" && verdictSaysRestored && counts.rolledBack > 0
          ? { claim: verdict.claim }
          : verdict,
        [
          ...aside,
          ...(limitedAgents.length > 0 && !placement
            ? [`delivery limited for ${list(limitedAgents.map(agentDisplayName))}`]
            : []),
          ...context,
        ],
      ),
      // A blocked operation stopped on a condition a person must resolve, so
      // its reason stands with its verdict; a failure's reason follows it, and
      // where neither says anything the state the unsettled units share does.
      ...(operationResult.blocking === undefined
        ? verdictReason === undefined
          ? !verdictSaysRestored && dispositionSaidOnce && settledAlike !== undefined
            ? { reason: settledAlike }
            : {}
          : { reason: verdictReason }
        : {
            ...(failureRepeatsARow
              ? {}
              : {
                  reason:
                    operationResult.blocking.detail.length > 0
                      ? operationResult.blocking.detail
                      : `${capitalized(blockingClass(operationResult.blocking.class))}.`,
                }),
            blocked: true,
          }),
    }),
    after: extraRows,
    next: options.suggestions ?? [],
  });
};

/**
 * The verdict and, when the outcome has one, its reason. A verdict after a
 * ledger is a bold toned line whose rows already carry their marks. A blocked
 * operation is waiting on a person, so its verdict is a callout that keeps its
 * attention mark and carries the reason beneath it, and the recoveries that
 * follow answer it; a problem with no ledger above it takes the same shape.
 */
export const verdictDoc = (verdict: {
  readonly ledger: boolean;
  readonly tone: Tone;
  readonly verdict: string;
  readonly moment?: "published";
  readonly aside: ReadonlyArray<string>;
  readonly reason?: string;
  readonly blocked?: true;
}): Lines => {
  if (verdict.blocked === true || (!verdict.ledger && verdict.reason !== undefined)) {
    return [
      textFormat.callout({
        tone: verdict.tone,
        title: emphatic(verdict.verdict),
        ...(verdict.aside.length === 0 ? {} : { aside: factParts(verdict.aside) }),
        ...(verdict.reason === undefined
          ? {}
          : { children: [textFormat.paragraph({ text: verdict.reason })] }),
      }),
    ];
  }
  return [
    textFormat.headline({
      tone: verdict.tone,
      text:
        verdict.moment === undefined
          ? emphatic(verdict.verdict)
          : [celebration(verdict.moment, verdict.verdict)],
      ...(verdict.ledger ? { verdict: true } : {}),
      ...(verdict.aside.length === 0 ? {} : { aside: factParts(verdict.aside) }),
    }),
    ...(verdict.reason === undefined ? [] : [textFormat.paragraph({ text: verdict.reason })]),
  ];
};

export const planDoc = (
  review: OperationResult<unknown>,
  options: {
    readonly invocation?: CommandInvocation;
    readonly verbosity: VerbosityLevel;
    readonly workspace?: WorkspaceScoping;
  },
): Lines => {
  const { units, mode } = review;
  if (units.length === 0) return [];
  const risks = review.riskConditions ?? [];
  // Both kinds can open the same approval prompt. Show the full candidate
  // before the question, even with quiet output.
  const gated = risks.some(
    (risk) =>
      risk.level === "confirmable" ||
      (risk.level === "override-required" && risk.policy === "accept-execution-changes"),
  );
  const { detailed } = ledgerViewPolicy(options.verbosity);
  const listAll = detailed || (mode === "apply" && gated);
  if (mode === "apply" && !listAll) return [];
  const presentation = reviewPresentation(presentationOf(review), options.invocation);
  const summary = summarizeProposals(units);
  const states = countUnitStates(units);
  const errors = states.blocked + states.failed;
  // The terminal result explains a fully blocked preview. Keep any
  // independent risks that the blocked rows do not already describe.
  // The migration selection opens the question and carries no additional warning.
  const conditions = risks.filter(
    (risk) =>
      (risk.level !== "confirmable" || risk.id !== "migration-selection") &&
      (risk.level !== "blocked" ||
        !units.some(
          (unit) =>
            (unit.state === "blocked" || unit.state === "failed") && unit.message === risk.detail,
        )),
  );
  if (mode === "preview" && errors === units.length && risks.length > 0 && conditions.length === 0)
    return [];
  const members = changedMemberCount(units, "proposed");
  const warnings = states.warnings + conditions.length;
  const listed = listAll
    ? units
    : units.filter(
        (unit) =>
          !inapplicable(unit) &&
          (unit.state !== "ready" ||
            unit.proposal !== "unchanged" ||
            unit.artifact?.retainedByPacks !== undefined ||
            (unit.warnings?.length ?? 0) > 0),
      );
  const folded = listAll ? [] : units.filter(inapplicable);
  const changeCounts = (["created", "updated", "removed"] as const).flatMap((change) => {
    const n = summary[change];
    return n === 0
      ? []
      : [count(n, change === "created" ? "install" : change === "updated" ? "update" : "removal")];
  });
  const where = titleCoverage(units);
  // Unchanged units the ledger leaves out are counted on a line of their own
  // beneath it, which names the flag that lists them; the verdict counts
  // them only where there is no ledger to hold that line.
  const unlisted = listed.length === 0 ? 0 : units.length - listed.length - folded.length;
  const aside = factParts([
    // A preview says first that it changed nothing; where it is, then what.
    mode === "preview"
      ? summary.unchanged === units.length
        ? "preview only"
        : NO_CHANGES_MADE
      : undefined,
    ...(mode === "preview" && where.scope !== undefined ? [scopePhrase(where.scope)] : []),
    ...(mode === "preview" && where.agents !== undefined ? [`for ${list(where.agents)}`] : []),
    ...(changeCounts.length > 1 ? changeCounts : []),
    summary.unchanged === 0 || unlisted > 0
      ? undefined
      : `${String(summary.unchanged)} ${unitState("unchanged")}`,
    summary.skipped === 0 ? undefined : `${String(summary.skipped)} ${unitState("skipped")}`,
    summary.unknown === 0 ? undefined : `${String(summary.unknown)} unknown`,
    warnings === 0 ? undefined : count(warnings, "warning"),
    errors === 0 ? undefined : count(errors, "error"),
  ]);
  const destinations =
    !detailed && presentation.verb.imperative === "install" ? sharedSkillPaths(listed) : [];
  const owners = new Map<string, string>();
  const { marked } = releaseAgeRows(review);
  const rows = listed.flatMap((unit) => ledgerUnits(presentation, unit));
  const ledger = foldedLedger(
    ledgerColumns(presentation, "Plan"),
    rows.flatMap((unit) => planRows(unit, presentation, detailed, destinations, owners, marked)),
    unlisted === 0
      ? []
      : [
          {
            mark: "unchanged",
            count: unlisted,
            noun: unitState("unchanged"),
            hint: VERBOSE_LIST_HINT,
          },
        ],
  );
  const withdrawalsOnly =
    presentation.verb.imperative === "migrate" &&
    rows.length > 0 &&
    rows.every((row) => row.state === "ready" && row.artifact?.packWithdrawal !== undefined);
  const claim =
    errors > 0 && summary.changing === 0
      ? `${capitalized(presentation.verb.imperative)} ${unitState(states.failed > 0 ? "failed" : "blocked")}`
      : summary.unknown > 0 && summary.changing === 0
        ? "Couldn't determine what would change"
        : summary.skipped + summary.notApplicable === units.length
          ? `Nothing to ${presentation.verb.imperative}`
          : (packClaim(presentation, units, mode, { direct: summary.changing, members }) ??
            planVerdict(presentation, mode, summary.changing));

  return operationResultDoc({
    verdictFirst: true,
    title:
      ledger.length === 0 || mode === "preview"
        ? []
        : titleDoc(operationTitle(presentation, mode), where),
    body: [
      ...((listed.length === 0 && warnings === 0) || withdrawalsOnly
        ? []
        : Option.match(review.description, {
            onNone: (): Lines => [],
            onSome: (description): Lines => [textFormat.paragraph({ text: description })],
          })),
      ...ledger,
      ...inapplicableNotes(folded, presentation),
      ...installDestinations([], destinations),
      ...nativeLocationsDoc(
        combineNativeLocationOutcomes(
          units.flatMap((unit) => settledUnitNativeLocations(unit, "preview")),
        ),
        detailed,
        true,
        [],
        rows.length > 0 && rows.every(explainsRetention),
      ),
    ],
    conditions: [
      ...groupedWarnings(units, options.workspace),
      ...conditions.map((risk) => conditionDoc({ tone: "warn", title: risk.detail })),
    ],
    verdict: [
      textFormat.headline({
        tone: "neutral",
        verdict: true,
        text: emphatic(claim),
        ...(aside.length === 0 ? {} : { aside }),
      }),
    ],
    // Where no gate opens there is nothing to answer, so the hint is the only
    // way a reader learns the details are one flag away.
    after:
      gated ||
      detailed ||
      summary.unchanged > 0 ||
      units.some((unit) => unit.artifact?.retainedByPacks !== undefined) ||
      !detailAwaitsVerbose(units)
        ? []
        : [textFormat.paragraph({ tone: "dim", text: DETAIL_HINT })],
  });
};

/** Paint the planning-time orientation through the application-owned screen. */
export const presentPlan = (review: OperationResult<unknown>) =>
  Effect.gen(function* () {
    const screen = yield* Output;
    if (screen.machine) return;
    const verbosity = yield* Verbosity;
    const store = yield* Effect.serviceOption(OperationInvocation);
    const invocation = Option.isSome(store)
      ? yield* Ref.get(store.value)
      : Option.none<CommandInvocation>();
    const doc = planDoc(review, {
      ...(Option.isSome(invocation) ? { invocation: invocation.value } : {}),
      workspace: yield* currentWorkspaceScoping,
      verbosity: verbosity.level,
    });
    if (doc.length === 0) return;
    yield* review.mode === "preview" ? writeResult(screen, doc) : writeNote(screen, doc);
  }).pipe(
    Effect.mapError(
      (cause) =>
        new PlanInteractionFailed({
          category: "internal",
          detail: "The plan could not be displayed.",
          cause,
        }),
    ),
  );
