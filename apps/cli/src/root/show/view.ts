import { agentDisplayName } from "../../operation-view.js";
import * as textFormat from "../../screen/paint-text.js";
import type { LocalInspectionDocument } from "@agentxm/workspace-features/inspection";
import type { NativeLocationRecord } from "@agentxm/workspace-kernel/locations";
import {
  ABSENT,
  list,
  count,
  conditionDoc,
  emptyDoc,
  extensionLabel,
  extensionName,
  fieldsDoc,
  tableDoc,
  urlSpan,
  scopePhrase,
  suggestionsDoc,
  type FormatLine,
  type Lines,
  type Text,
} from "../../screen/index.js";
import { extensionTitle } from "../inventory-view.js";

/** A titled group of a detail page; the painter sets sibling groups apart. */
const group = (title: Text, children: Lines): FormatLine => textFormat.section({ title, children });

const nativeAddress = (location: NativeLocationRecord): string => {
  const address = location.address;
  switch (address.kind) {
    case "key-path":
      return `${address.path} (${address.keys.join(" → ")})`;
    case "region":
      return `${address.path} (region ${address.region})`;
    case "hook-registrations":
      return `${address.path} (${address.settingsKey}; scripts: ${address.scriptRoots.join(", ")})`;
    case "entry":
    case "file":
      return address.path;
  }
};

const nativeDoc = (result: LocalInspectionDocument): Lines => [
  ...result.nativeReaderDeclarations.map((declaration) =>
    group(
      `Native reader declaration ${declaration.id}`,
      fieldsDoc(declaration, [
        { label: "Potential readers", value: (row) => row.potentialReaders.join(", ") || ABSENT },
        {
          label: "Availability default",
          value: (row) =>
            row.availabilityDefault === undefined
              ? "no shared observation declaration"
              : `${row.availabilityDefault.state} for ${row.availabilityDefault.appliesTo === "potential-readers" ? "declared potential readers" : row.availabilityDefault.appliesTo.join(", ")}${row.availabilityDefault.reason === undefined ? "" : `: ${row.availabilityDefault.reason}`}`,
        },
      ]),
    ),
  ),
  ...result.nativeLocations.map((location) =>
    group(
      `Native location ${location.id}`,
      fieldsDoc(location, [
        { label: "Address", value: nativeAddress },
        { label: "Scope", value: (row) => row.scope },
        { label: "Evidence phase", value: (row) => row.phase },
        { label: "Aliases", value: (row) => row.aliases.join(", ") || ABSENT },
        {
          label: "Ownership",
          value: (row) => `${row.ownership}${row.proof === undefined ? "" : `: ${row.proof}`}`,
        },
        { label: "State", value: (row) => row.state },
        { label: "Mechanism", value: (row) => row.mechanism ?? ABSENT },
        {
          label: "Configured consumers",
          value: (row) => row.configuredConsumers.join(", ") || ABSENT,
        },
        {
          label: "Reader declaration",
          value: (row) => `${row.readerDeclarationRef}; availability is not implied`,
        },
        {
          label: "Availability",
          value: (row) =>
            [
              ...row.availability.observations.map(
                (observation) =>
                  `${observation.agentId}: ${observation.state}${observation.reason === undefined ? "" : ` (${observation.reason})`}`,
              ),
            ].join("; ") || "no explicit availability observations",
        },
        { label: "Policy", value: (row) => row.policyReasons.join("; ") || ABSENT },
        { label: "Reason", value: (row) => row.reason ?? ABSENT },
      ]),
    ),
  ),
];

const packDoc = (
  item: LocalInspectionDocument["items"][number],
  result: LocalInspectionDocument,
): Lines => {
  const pack = item.pack;
  if (pack === undefined) return [];
  const identities = new Map([
    ...result.items.map((subject) => [subject.id, subject.identity] as const),
    ...result.supportingSubjects.map((subject) => [subject.id, subject.identity] as const),
  ]);
  return [
    ...fieldsDoc(pack, [
      {
        label: "Pack membership",
        value: (value) =>
          value.membership === "known"
            ? count(value.members.length, "declared member")
            : value.membership,
      },
      { label: "Pack routes", value: (value) => value.routes },
      ...(pack.reason === undefined
        ? []
        : [{ label: "Membership evidence", value: () => pack.reason ?? ABSENT }]),
    ]),
    ...tableDoc(pack.members, [
      {
        header: "Member",
        role: "name",
        value: (member) => {
          const identity = identities.get(member.subjectRef);
          return extensionName(identity?.fqn ?? identity?.name ?? member.subjectRef, "auto");
        },
      },
      {
        header: "Constraint",
        priority: "optional",
        value: (member) => member.declaration.constraint,
      },
      {
        header: "Declared source",
        priority: "optional",
        value: (member) => member.declaration.endpoint ?? "inherited",
      },
      {
        header: "Local names",
        priority: "optional",
        value: (member) => member.localNames.join(", ") || ABSENT,
      },
      {
        header: "Bound source",
        priority: "optional",
        value: (member) =>
          member.sourceIdentity === null
            ? ABSENT
            : `${member.sourceIdentity.authority}: ${member.sourceIdentity.endpoint ?? member.sourceIdentity.locator ?? member.sourceIdentity.fqn ?? ABSENT}`,
      },
      {
        header: "Resolution",
        priority: "required",
        value: (member) =>
          `${member.resolution.status}${member.resolution.status === "unresolved" ? `: ${member.resolution.reason}` : ""}`,
      },
      { header: "Version", priority: "required", value: (member) => member.version ?? ABSENT },
      {
        header: "Reachability",
        priority: "required",
        value: (member) => member.reachability ?? ABSENT,
      },
    ]),
  ];
};

/** Requests that did not resolve and observations AXM could not make, as conditions. */
const inspectionConditions = (result: LocalInspectionDocument): ReadonlyArray<FormatLine> => {
  const unresolved = result.requests.filter((request) => request.code !== 0);
  const diagnostics = result.observationDiagnostics.map((diagnostic) =>
    diagnostic.path === undefined
      ? diagnostic.message
      : `${diagnostic.path}: ${diagnostic.message}`,
  );
  return [
    ...unresolved.map((request) =>
      conditionDoc({
        tone: "warn",
        title: `${request.input} ${request.resolution === "conflict" ? "is ambiguous" : "not found"} ${scopePhrase(result.scope)}`,
        ...(request.reason === undefined ? {} : { body: [request.reason] }),
      }),
    ),
    ...(diagnostics.length === 0
      ? []
      : [conditionDoc({ tone: "warn", title: "Inspection incomplete", body: diagnostics })]),
  ];
};

export const localInspectionDoc = (result: LocalInspectionDocument, detailed = false): Lines => {
  const next = suggestionsDoc(
    [...new Set(result.requests.flatMap((request) => request.navigation ?? []))].map((cmd) => ({
      description: "Inspect available local entries",
      cmd,
    })),
  );
  const conditions = inspectionConditions(result);
  if (result.items.length === 0 && conditions.length === 0 && result.coverage.state === "complete")
    return [...emptyDoc({ statement: "No local subjects found" }), ...next];
  return [
    ...conditions,
    ...(result.coverage.state === "complete"
      ? []
      : [
          conditionDoc({
            tone: "warn",
            title: `Local inspection coverage is ${result.coverage.state}`,
            body: result.coverage.reasons,
          }),
        ]),
    ...localInspectionGroups(result, detailed),
    ...next,
  ];
};

type Subject = LocalInspectionDocument["items"][number];

const sourceValue = (item: Subject): Text => {
  const { locator, endpoint } = item.identity.source;
  const source = locator ?? endpoint;
  if (source === undefined) return item.identity.source.authority;
  return /^https?:\/\//u.test(source) ? [urlSpan(source)] : source;
};

const stateDetails = (item: Subject): Lines =>
  fieldsDoc(item, [
    { label: "Local name", value: (value) => value.identity.name },
    {
      label: "Type",
      value: ({ identity: { type } }) =>
        type === undefined ? "unmanaged" : [extensionLabel(type, type)],
    },
    { label: "Source authority", value: (value) => value.identity.source.authority },
    { label: "Desired", value: (value) => value.desired.state },
    {
      label: "Accepted",
      value: (value) =>
        `${value.accepted.state}${value.accepted.version === undefined ? "" : ` (${value.accepted.version})`}`,
    },
    {
      label: "Observed",
      value: (value) =>
        `${value.observed.state}${value.observed.path === undefined ? "" : `: ${value.observed.path}`}`,
    },

    {
      label: "Coverage",
      value: (value) =>
        [
          { label: "Desired", coverage: value.desired.coverage },
          { label: "Accepted", coverage: value.accepted.coverage },
          { label: "Observed", coverage: value.observed.coverage },
          { label: "Retention", coverage: value.retention.coverage },
        ]
          .map(
            ({ label, coverage }) =>
              `${label}: ${coverage.state}${coverage.reasons.length === 0 ? "" : ` (${coverage.reasons.join("; ")})`}`,
          )
          .join("; "),
    },
  ]);

/** Keep individual exceptions visible and state identical per-agent evidence once. */
const agentResults = (item: Subject, detailed: boolean): Lines => {
  const [first, ...rest] = item.agentOutcomes;
  if (
    !detailed &&
    first !== undefined &&
    rest.length > 0 &&
    rest.every((row) => row.outcome === first.outcome && row.reason === first.reason)
  ) {
    return fieldsDoc(first, [
      {
        label: "Agent outcome",
        value: (row) =>
          `${row.outcome.replaceAll("-", " ")} for ${list(item.agentOutcomes.map((agent) => agentDisplayName(agent.agentId)))}`,
      },
      { label: "Reason", value: (row) => row.reason },
    ]);
  }
  return tableDoc(item.agentOutcomes, [
    { header: "Agent", role: "name", value: (row) => agentDisplayName(row.agentId) },
    { header: "Outcome", priority: "required", value: (row) => row.outcome.replaceAll("-", " ") },
    { header: "Reason", priority: "required", value: (row) => row.reason },
  ]);
};

const localInspectionGroups = (result: LocalInspectionDocument, detailed: boolean): Lines => [
  ...result.items.map((item) =>
    group(extensionTitle(item.identity.type, item.identity.fqn ?? item.identity.name), [
      ...fieldsDoc(item, [
        {
          label: "Local content",
          value: ({ observed, accepted }) =>
            [
              observed.state,
              ...(observed.manifestVersion === undefined
                ? []
                : [`version ${observed.manifestVersion}`]),
              ...(observed.drift === "detected" ? ["local changes detected"] : []),
              ...(accepted.version === undefined || accepted.version === observed.manifestVersion
                ? []
                : [`expected version ${accepted.version}`]),
            ].join(", "),
        },
        {
          label: "Retained because",
          value: (value) =>
            value.retention.reasons.map((reason) => reason.detail).join("; ") ||
            "no independent reason established by this inspection",
        },
        {
          label: "Native coverage",
          value: (value) =>
            `${value.nativeCoverage.state.replaceAll("-", " ")}${value.nativeCoverage.reasons.length === 0 ? "" : `: ${value.nativeCoverage.reasons.join("; ")}`}`,
        },
        { label: "Runtime", value: ({ runtime }) => runtime.state.replaceAll("-", " ") },
        { label: "Scope", value: (value) => value.identity.scope },
        { label: "Source", value: sourceValue },
        {
          label: "Configured agents",
          value: (value) => list(value.agents.configured.map(agentDisplayName)) || ABSENT,
        },
        {
          label: "Native locations",
          value: (value) =>
            value.nativeLocationRefs
              .map(
                (id) =>
                  result.nativeLocations.find((location) => location.id === id)?.address.path ?? id,
              )
              .join(", ") || "no native location established",
        },
        {
          label: "Editing",
          value: (value) =>
            `${value.editing.kind === "authoring-transition-required" ? "Requires an authoring transition" : value.editing.kind.replaceAll("-", " ")}${value.editing.address === undefined ? "" : `: ${value.editing.address.path}${value.editing.address.keys === undefined ? "" : ` (${value.editing.address.keys.join(" → ")})`}`}`,
        },
      ]),
      ...(item.duplicateDiscoveries.length === 0
        ? []
        : [
            conditionDoc({
              tone: "warn",
              title: "Duplicate discovery",
              body: item.duplicateDiscoveries.map(
                (duplicate) =>
                  `${agentDisplayName(duplicate.agentId)} already discovers ${duplicate.nativeLocationRefs.length} native locations`,
              ),
            }),
          ]),
      ...(detailed ? stateDetails(item) : []),
      ...packDoc(item, result),
      ...(item.knowledge === undefined
        ? []
        : fieldsDoc(item.knowledge, [
            { label: "Concepts", value: (knowledge) => String(knowledge.concepts) },
            { label: "Knowledge diagnostics", value: (knowledge) => String(knowledge.diagnostics) },
          ])),
      ...(item.mcp === undefined
        ? []
        : [
            ...fieldsDoc(item.mcp, [
              { label: "Local name", value: () => item.identity.name },
              {
                label: "Activation",
                value: () =>
                  item.desired.enabled === null
                    ? "undeclared"
                    : item.desired.enabled
                      ? "enabled"
                      : "disabled",
              },
              { label: "Authentication", value: (mcp) => mcp.authentication ?? "Not established" },
              { label: "Source version locked", value: (mcp) => String(mcp.sourceVersionLocked) },
              {
                label: "Runtime artifact pinned",
                value: (mcp) =>
                  mcp.runtimeArtifactPinned === null
                    ? "not established"
                    : String(mcp.runtimeArtifactPinned),
              },
              { label: "Working directory", value: (mcp) => mcp.cwd },
            ]),
            ...tableDoc(item.mcp.distributions, [
              { header: "Distribution", role: "name", value: (distribution) => distribution.id },
              { header: "Kind", value: (distribution) => distribution.kind },
              { header: "Transport", value: (distribution) => distribution.transport },
              { header: "Destination", value: (distribution) => distribution.destination },
              {
                header: "Selected",
                priority: "required",
                value: (distribution) => String(distribution.selected),
              },
              {
                header: "Support",
                priority: "required",
                value: (distribution) =>
                  distribution.supported ? "supported" : (distribution.reason ?? "unsupported"),
              },
            ]),
            ...item.mcp.distributions.flatMap((distribution) =>
              tableDoc(
                distribution.inputs,
                [
                  { header: "Input", role: "name", value: (input) => input.id },
                  {
                    header: "Required",
                    priority: "required",
                    value: (input) => String(input.required),
                  },
                  {
                    header: "Secret",
                    priority: "required",
                    value: (input) => String(input.secret),
                  },
                  { header: "Repeated", value: (input) => String(input.repeated) },
                  { header: "Default", value: (input) => (input.hasDefault ? "declared" : ABSENT) },
                ],
                { caption: distribution.id },
              ),
            ),
          ]),
      ...agentResults(item, detailed),
      ...item.agentOutcomes.flatMap((agent) =>
        (agent.manualActions ?? []).map((text) =>
          textFormat.paragraph({ text: `${agentDisplayName(agent.agentId)}: ${text}` }),
        ),
      ),
      ...item.agentOutcomes.flatMap((agent) => {
        const hook = agent.hook;
        if (hook === undefined) return [];
        return [
          group(`${agent.agentId}: ${hook.implementationId}`, [
            ...fieldsDoc(
              {
                protocol: hook.protocol,
                runtime: hook.runtimeAvailability,
                invocation: hook.nativeInvocation,
                conditions: hook.conditions.join("; ") || ABSENT,
                evidence: `${hook.fixtureEvidence.state}: ${hook.fixtureEvidence.reason}`,
              },
              [
                { label: "Protocol", value: (row) => row.protocol },
                { label: "Runtime availability", value: (row) => row.runtime },
                { label: "Native invocation", value: (row) => row.invocation },
                { label: "Conditions", value: (row) => row.conditions },
                { label: "Fixture evidence", value: (row) => row.evidence },
              ],
            ),
            ...tableDoc(hook.bindings, [
              { header: "Binding", role: "name", value: (row) => row.id },
              { header: "Event", value: (row) => row.event },
              { header: "Matcher", value: (row) => row.matcher ?? ABSENT },
              { header: "Runtime", value: (row) => row.runtime },
              { header: "Entrypoint", value: (row) => row.entrypoint },
              {
                header: "Required outcomes",
                value: (row) => row.requiredOutcomes.join(", ") || ABSENT,
              },
              {
                header: "Required operations",
                value: (row) => row.requiredOperations.join(", ") || ABSENT,
              },
            ]),
            ...fieldsDoc(hook.configuration, [
              { label: "Configuration", value: (row) => row.status },
            ]),
            ...tableDoc(hook.configuration.fields, [
              { header: "Setting", role: "name", value: (row) => row.key },
              { header: "Source", value: (row) => row.source },
              {
                header: "Value",
                priority: "required",
                value: (row) =>
                  row.redacted
                    ? "[redacted]"
                    : row.value === null
                      ? ABSENT
                      : JSON.stringify(row.value),
              },
            ]),
            ...tableDoc(hook.configuration.issues, [
              { header: "Setting", role: "name", value: (row) => row.key },
              { header: "Issue", priority: "required", value: (row) => row.message },
            ]),
            ...(hook.fixtureEvidence.receipt === undefined
              ? []
              : tableDoc(
                  hook.fixtureEvidence.receipt.fixtures,
                  [
                    { header: "Fixture", role: "name", value: (row) => row.fixture },
                    { header: "Implementation", value: (row) => row.implementation },
                    { header: "Result", priority: "required", value: (row) => row.outcome },
                    { header: "Detail", value: (row) => row.detail },
                  ],
                  { caption: "Recorded fixture execution; native invocation was not observed" },
                )),
          ]),
        ];
      }),
    ]),
  ),
  ...(detailed ? nativeDoc(result) : []),
];
