import * as Effect from "effect/Effect";
import * as DateTime from "effect/DateTime";
import * as Schema from "effect/Schema";
import { Param, Argument, Command } from "effect/cli";
import {
  agentById,
  agentCapabilityStatus,
  axmIntegrationStatus,
  getSupportedExtensionTypesForAgent,
  listCapabilities,
  AgentCatalogCapabilitySchema,
  AgentProfileSchema,
  PermissionsExtensionCapabilitySchema,
  AxmSupportSchema,
  AxmVerificationSchema,
  makeAgentCatalogCapability,
  capabilityVerificationAgeReport,
  CapabilityVerificationAgeSchema,
  type CapabilityVerificationAge,
  NativeReadLocationSchema,
  type Agent,
} from "@agentxm/extension-model/unstable/agent-capabilities";
import { emitResult, count, fieldsDoc, tableDoc, type ViewColumn } from "../../screen/index.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import { withRuntime } from "../../runtime.js";
import { readOnlyCapabilities, withCommandCapabilities } from "../shared/command-capabilities.js";
import { lifecycleCell } from "./lifecycle-cell.js";
import { agentLifecycle, validateAgentId } from "@agentxm/workspace-features/configuration";
import { failureToAppError } from "../../app-error/conversions.js";

const NONE = "-";

const AgentCapabilityItemSchema = Schema.Struct({
  type: Schema.String,
  /** Canonical extension capability identifier. */
  capabilityKey: Schema.String,
  /** Vendor surface, including deprecated native and plugin integrations. */
  native: Schema.String,
  /** AXM integration status for this capability. */
  axm: Schema.String,
  locations: Schema.Array(NativeReadLocationSchema),
  scopes: Schema.String,
  assessment: AgentCatalogCapabilitySchema,
  freshness: Schema.NullOr(CapabilityVerificationAgeSchema),
});

type AgentCapabilityItem = typeof AgentCapabilityItemSchema.Type;

export const AgentCapabilitiesOutputSchema = Schema.Struct({
  agent: Schema.String,
  name: Schema.String,
  lifecycle: Schema.String,
  asOf: Schema.String,
  freshness: Schema.Array(CapabilityVerificationAgeSchema),
  profile: Schema.NullOr(AgentProfileSchema),
  // Permissions are an agent setting. Keep the extension list and count stable.
  permissions: Schema.Struct({
    native: PermissionsExtensionCapabilitySchema.fields.native,
    axm: Schema.Struct({
      status: AxmSupportSchema,
      writer: Schema.Boolean,
      reason: Schema.NullOr(Schema.String),
      verification: Schema.NullOr(AxmVerificationSchema),
    }),
  }),
  supported: Schema.Array(Schema.String),
  items: Schema.Array(AgentCapabilityItemSchema),
  count: Schema.Number,
});

const locationSummary = (locations: AgentCapabilityItem["locations"]) =>
  locations
    .map((location) => {
      const anchor =
        location.root === "home" ? "~/" : location.root === "xdg-config" ? "$XDG_CONFIG_HOME/" : "";
      return `${location.scope}: ${anchor}${location.path}${location.applicability.kind === "conditional" ? " (conditional)" : ""}`;
    })
    .join("; ") || NONE;

const AgentCapabilityColumns = [
  { header: "Type", priority: "required", value: (row: AgentCapabilityItem) => row.type },
  {
    header: "Capability",
    priority: "required",
    value: (row: AgentCapabilityItem) => row.capabilityKey,
  },
  { header: "Native", value: (row: AgentCapabilityItem) => row.native },
  { header: "AXM", value: (row: AgentCapabilityItem) => row.axm },
  {
    header: "Installability",
    value: (row: AgentCapabilityItem) => row.assessment.installability.status,
  },
  {
    header: "Evidence",
    value: (row: AgentCapabilityItem) => {
      const review = row.assessment.native.review;
      const verification = row.assessment.axm.verification;
      const age = row.freshness;
      return [
        review === null
          ? "Source review missing"
          : `Sources reviewed ${review.reviewedAt} (${age?.reviewAgeDays ?? "?"} days${age?.reviewOverdue === true ? ", overdue" : ""})`,
        verification === null
          ? "Execution verification missing"
          : `${verification.boundary} verified ${verification.verifiedAt} (${age?.verificationAgeDays ?? "?"} days${age?.verificationOverdue === true ? ", overdue" : ""})`,
      ].join("; ");
    },
  },
  {
    header: "Qualifications",
    priority: "optional",
    value: (row: AgentCapabilityItem) =>
      [
        ...row.assessment.installability.conditions,
        ...row.assessment.installability.limitations,
      ].join("; ") || NONE,
  },
  {
    header: "Locations",
    priority: "optional",
    value: (row: AgentCapabilityItem) => locationSummary(row.locations),
  },
  { header: "Scopes", priority: "optional", value: (row: AgentCapabilityItem) => row.scopes },
] satisfies ReadonlyArray<ViewColumn<AgentCapabilityItem>>;

const capabilityRows = (
  agent: Agent,
  freshness: ReadonlyArray<CapabilityVerificationAge>,
): ReadonlyArray<AgentCapabilityItem> =>
  listCapabilities(agent).map(({ type, capability }) => {
    const native = capability.native;
    return {
      type,
      capabilityKey: type,
      native: agentCapabilityStatus(capability),
      axm: axmIntegrationStatus(capability),
      locations: "locations" in native ? native.locations : [],
      scopes: "scopes" in native ? [...native.scopes].sort().join(", ") : NONE,
      assessment: makeAgentCatalogCapability(agent, capability),
      freshness: freshness.find((entry) => entry.capability === type) ?? null,
    };
  });

export const handleAgentsCapabilities = Effect.fn("Agents.capabilities")(function* (
  agentId: string,
) {
  const selected = yield* Effect.fromResult(validateAgentId(agentId)).pipe(
    Effect.mapError(failureToAppError),
  );
  const agent = agentById(selected);
  const asOf = DateTime.formatIsoDate(yield* DateTime.now);
  const freshness = capabilityVerificationAgeReport([agent], asOf);
  const items = capabilityRows(agent, freshness);
  const output = {
    agent: agent.id,
    name: agent.name,
    lifecycle: agentLifecycle(agent.id).state,
    asOf,
    freshness,
    profile: agent.profile ?? null,
    permissions: {
      native: agent.permissions.native,
      axm: {
        status: agent.permissions.axm.status,
        writer: agent.permissions.axm.writer !== null,
        reason: agent.permissions.axm.reason ?? null,
        verification: agent.permissions.axm.verification ?? null,
      },
    },
    supported: [...getSupportedExtensionTypesForAgent(agent)],
    items,
    count: items.length,
  };

  yield* emitResult(output, AgentCapabilitiesOutputSchema, () => {
    const lifecycle = lifecycleCell(agent.id);
    return [
      ...tableDoc(items, AgentCapabilityColumns, {
        caption: `${agent.name}${lifecycle === "" ? "" : ` (${lifecycle})`}   ${count(items.length, "extension type")}`,
      }),
      ...fieldsDoc(output.permissions, [
        {
          label: "Permissions",
          value: ({ native, axm }) =>
            `${native.availability.via}, AXM ${axm.writer ? "writer" : axm.status}`,
        },
        {
          label: "Locations",
          value: ({ native }) => ("locations" in native ? locationSummary(native.locations) : NONE),
        },
        {
          label: "Evidence",
          value: ({ native, axm }) =>
            [
              native.review === undefined
                ? "Source review missing"
                : `Sources reviewed ${native.review.reviewedAt}`,
              axm.verification === null
                ? "Execution verification missing"
                : `${axm.verification.boundary} verified ${axm.verification.verifiedAt}`,
            ].join(", "),
        },
        {
          label: "Qualifications",
          value: ({ native, axm }) =>
            [
              native.notes,
              ...(native.review?.conditions ?? []),
              ...(native.review?.limitations ?? []),
              axm.reason,
            ]
              .filter(Boolean)
              .join(" ") || NONE,
        },
      ]),
    ];
  });
});

const capabilitiesConfig = {
  id: Argument.String("id").pipe(
    Param.withDescription("Coding-agent ID, such as claude-code or cursor"),
  ),
} as const;

export const capabilitiesCommand = Command.make("capabilities", capabilitiesConfig, ({ id }) =>
  handleAgentsCapabilities(id).pipe(withRuntime()),
).pipe(
  withArgvTracking(capabilitiesConfig),
  withCommandCapabilities(readOnlyCapabilities()),
  Command.withDescription(
    "Show what one coding agent supports, and how far AXM integrates with it",
  ),
  Command.withExamples([
    {
      command: "axm agents capabilities claude-code",
      description: "Show Claude Code's modeled extension capabilities",
    },
    {
      command: "axm agents capabilities grok-cli",
      description: "Show Grok Build CLI capabilities and permissions",
    },
    {
      command: "axm agents capabilities cursor --json",
      description: "Show Grok Build Desktop (formerly Cursor) as JSON",
    },
  ]),
);
