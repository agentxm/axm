import type { MigrationRow } from "@agentxm/workspace-features/lifecycle";
import {
  publicRecoveryValue,
  recoveryPositional,
  recoverySwitch,
  renderCommandInvocation,
  type OperationWarning,
} from "@agentxm/workspace-kernel/operations";
import type { VerbosityLevel } from "../../cli-flags/index.js";
import {
  conditionDoc,
  count,
  factParts,
  invocation,
  ledgerViewPolicy,
  list,
  type Lines,
} from "../../screen/index.js";
import * as textFormat from "../../screen/paint-text.js";
import {
  commandForScope,
  NO_SCOPED_ROUTES,
  type WorkspaceScoping,
} from "../shared/scoped-command.js";

export type LifecycleNotice = Exclude<OperationWarning, string>;

export const migrationCommand = (
  workspace: WorkspaceScoping | undefined,
  extension?: string,
  preview = false,
) =>
  renderCommandInvocation(
    commandForScope(
      {
        command: [extension === undefined || preview ? "migrate" : "view"],
        arguments:
          extension === undefined
            ? []
            : [
                recoverySwitch("--preview", preview),
                recoveryPositional(publicRecoveryValue(extension)),
              ],
      },
      workspace?.scope ?? "project",
      workspace?.routes ?? NO_SCOPED_ROUTES,
      workspace?.directory,
    ),
  );

/** Keep publisher messages and dependency context out of the decision unless requested. */
export const lifecycleDoc = (
  notices: ReadonlyArray<LifecycleNotice>,
  workspace: WorkspaceScoping | undefined,
  verbosity: VerbosityLevel,
  review?: ReadonlyArray<MigrationRow>,
): Lines => {
  const { quiet, detailed } = ledgerViewPolicy(verbosity);
  const deprecated = new Map(
    notices.flatMap((notice) =>
      "deprecation" in notice ? [[notice.extensionRef, notice.deprecation] as const] : [],
    ),
  );
  const archived = new Map(
    notices.flatMap((notice) =>
      "archival" in notice ? [[notice.extensionRef, notice.archival] as const] : [],
    ),
  );
  const remaining = new Set([...archived.keys()].filter((name) => !deprecated.has(name)));
  const entries = [...deprecated].map(([name, advice]): Lines => {
    const row = review?.find((entry) => entry.source === name);
    const replacement = advice.replacement;
    const available = replacement?.status === "available";
    const target =
      row?.restriction ??
      (available
        ? row?.installedReplacement
          ? `${replacement.fqn} already installed`
          : `use ${replacement.fqn}`
        : replacement === undefined
          ? advice.reason
          : "replacement unavailable");
    const labels = [name, target];
    if (archived.has(name)) labels.push("archived");
    const members = row?.members.filter((member) => remaining.delete(member.name)) ?? [];
    const action =
      review === undefined
        ? migrationCommand(
            workspace,
            name,
            advice.reason === "obsolete" || (advice.reason === "superseded" && available),
          )
        : undefined;
    if (quiet && action !== undefined)
      return [
        textFormat.summary({
          parts: factParts([
            target,
            ...(archived.has(name) ? ["archived"] : []),
            invocation(action),
          ]),
        }),
      ];
    const messages = [
      advice.message,
      archived.get(name)?.message,
      ...members.map((member) => archived.get(member.name)?.message),
    ];
    return [
      textFormat.paragraph({ text: labels.join(", ") }),
      ...(members.length === 0
        ? []
        : [
            textFormat.paragraph({
              text: "Archived members include " + list(members.map((member) => member.name)),
            }),
          ]),
      ...(detailed
        ? [...new Set(messages)].flatMap((message) =>
            message ? [textFormat.paragraph({ text: message })] : [],
          )
        : []),
      ...(action === undefined ? [] : [textFormat.paragraph({ text: invocation(action) })]),
    ];
  });
  return [
    ...(entries.length
      ? [
          conditionDoc({
            tone: "warn",
            title: count(entries.length, "deprecated extension"),
            children: [textFormat.entries(entries)],
          }),
        ]
      : []),
    ...(remaining.size
      ? [
          conditionDoc({
            tone: "info",
            title: count(remaining.size, "archived extension"),
            body: [...remaining].flatMap((name) => {
              const message = archived.get(name)?.message;
              return detailed && message ? [name, message] : [name];
            }),
          }),
        ]
      : []),
  ];
};
