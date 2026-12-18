import * as Arr from "effect/Array";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import {
  extensionTypeLabels,
  extensionTypePluralLabels,
  extensionTypeToPlural,
} from "@agentxm/extension-model/unstable/extensions";
import { redactCredentialText } from "@agentxm/host-primitives";
import {
  credentialFreeLocatorRecoveryValue,
  type OperationRefused,
  type Plan,
  warningText,
} from "@agentxm/workspace-kernel/operations";
import type { WorkspaceScope } from "@agentxm/extension-model/unstable/workspace-scope";
import type { Settings } from "@agentxm/workspace-kernel/workspace-state";
import { configurationRefused } from "@agentxm/workspace-features/configuration";
import * as textFormat from "../../screen/paint-text.js";
import {
  extensionLabel,
  extensionName,
  headingDoc,
  headlineDoc,
  list,
  pathSpan,
  type Lines,
} from "../../screen/index.js";
import { agentDisplayName, installationPaths } from "../../operation-view.js";

export const publicInstallSource = (source: string) => {
  const locator = credentialFreeLocatorRecoveryValue(source);
  return locator._tag === "Public" && !/\p{Cc}/u.test(locator.value)
    ? redactCredentialText(locator.value)
    : "install source";
};

/** Only in scope while an install is asking setup's questions. */
export interface InstallReview {
  readonly subject: string;
  readonly scope: WorkspaceScope;
  readonly skillAgents: ReadonlySet<string> | undefined;
  readonly preview: (settings: Settings) => Effect.Effect<Lines, OperationRefused>;
}
export const PendingInstall = Context.Reference<InstallReview | undefined>("axm/PendingInstall", {
  defaultValue: () => undefined,
});

/** Agents may support different subsets of a type. Group only identical limitations. */
export const installLimitations = (plan: Plan<unknown, unknown>): Lines => {
  const statuses = plan.jobs.flatMap((job) =>
    job.steps.flatMap(
      (step) => step.agentOutputStatuses ?? step.artifact?.agentOutputStatuses ?? [],
    ),
  );
  return Object.values(Arr.groupBy(statuses, (status) => status.extensionType)).flatMap((group) => {
    const unsupported = group.filter((status) => status.outcome === "unsupported");
    if (unsupported.length === 0) return [];
    const type = group[0].extensionType;
    const plural = extensionTypePluralLabels[extensionTypeToPlural[type]];
    const names = new Set(group.map((status) => status.name));
    const byAgent = Arr.groupBy(unsupported, (status) => status.agentId);
    const bySubject = Arr.groupBy(Object.values(byAgent), (outcomes) => {
      const affected = [...new Set(outcomes.map((status) => status.name))].sort();
      if (affected.length === names.size) return plural;
      return `${affected.length === 1 ? extensionTypeLabels[type] : plural} ${list(affected)}`;
    });
    return Object.entries(bySubject).flatMap(([subject, agents]) =>
      headlineDoc(
        "warn",
        `${subject} unavailable for ${list(agents.map(([first]) => agentDisplayName(first.agentId)))}`,
      ),
    );
  });
};

interface InstallSelection {
  readonly source: string;
  readonly labels: ReadonlyArray<string>;
  readonly skills: boolean;
  readonly agents: ReadonlyArray<string>;
}

export const installationSummaryDoc = (
  { source, labels, skills, agents }: InstallSelection,
  paths: ReadonlyArray<string>,
): Lines => {
  const noun = skills ? "Skill" : "Extension";
  const label = labels.length === 1 ? noun : `${noun}s`;
  const single = labels.length === 1 ? labels[0] : undefined;
  const destinations = installationPaths(labels, paths);
  return [
    ...headingDoc("Installation summary"),
    textFormat.fields({
      compact: true,
      fields: [
        {
          label: skills ? [extensionLabel("skill", label)] : label,
          value: single === undefined ? list(labels) : extensionName(single, "auto"),
        },
        { label: "Source", value: source },
        {
          label: agents.length === 1 ? "Agent" : "Agents",
          value: agents.length ? list(agents.map(agentDisplayName)) : "None",
        },
        ...destinations.map((path, index) => ({
          label: index > 0 ? "" : destinations.length === 1 ? "Destination" : "Destinations",
          value: [pathSpan(path)],
        })),
      ],
    }),
  ];
};

/** Review only the facts the planner established. Execution still owns risk approval. */
export const reviewInstallPlan = (plan: Plan<unknown, unknown>, selection: InstallSelection) =>
  Effect.gen(function* () {
    const steps = plan.jobs.flatMap((job) => job.steps);
    const blocked = steps.find((step) => step.readiness === "error");
    if (blocked)
      return yield* configurationRefused({ category: "validation", detail: blocked.errorMessage });
    const warnings = new Set([
      ...steps.flatMap((step) => (step.readiness === "warn" ? step.warnings.map(warningText) : [])),
      ...(plan.riskConditions ?? []).map((risk) => risk.detail),
    ]);
    const paths = steps.flatMap(
      (step) => step.artifact?.targets?.map((target) => target.path) ?? [],
    );
    return [
      ...installationSummaryDoc(selection, paths),
      ...[...warnings].flatMap((warning) => headlineDoc("warn", warning)),
      ...installLimitations(plan),
    ];
  });
