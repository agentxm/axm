import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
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

export const skillLimitations = (plan: Plan<unknown, unknown>) => {
  const unavailable = new Set(
    plan.jobs.flatMap((job) =>
      job.steps.flatMap((step) =>
        (step.agentOutputStatuses ?? step.artifact?.agentOutputStatuses ?? [])
          .filter((agent) => agent.extensionType === "skill" && agent.outcome === "unsupported")
          .map((agent) => agentDisplayName(agent.agentId)),
      ),
    ),
  );
  return unavailable.size > 0
    ? headlineDoc("warn", `Skills unavailable for ${list([...unavailable])}`)
    : [];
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
      ...skillLimitations(plan),
    ];
  });
