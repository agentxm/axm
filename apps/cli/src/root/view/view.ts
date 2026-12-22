import * as textFormat from "../../screen/paint-text.js";
import {
  publicRecoveryValue,
  recoveryPositional,
  recoverySwitch,
  type FailureSuggestedAction,
} from "@agentxm/workspace-kernel/operations";

import type { DeprecationView } from "@agentxm/extension-model/unstable/extensions/deprecation";
import type { ArchivalView } from "@agentxm/extension-model/unstable/extensions/archival";

import type { ViewDocument } from "@agentxm/workspace-features/inspection";

import {
  ABSENT,
  day,
  factParts,
  suggestionsDoc,
  type Lines,
  type Field,
  type Span,
  type SummaryPart,
  type Text,
} from "../../screen/index.js";
import { extensionTitle } from "../inventory-view.js";

/** Versions the page names before it gives the total instead. */
const LISTED_VERSIONS = 5;

const dim = (value: string): Span => ({ text: value, tone: "dim" });

/**
 * The identity line's aside: what kind of extension this is, who can see it,
 * and whether it is still active. A deprecated extension says so in warning
 * tone, because it is the one fact that changes what a reader should do.
 */
const identityAside = (data: ViewDocument): ReadonlyArray<SummaryPart> =>
  factParts([
    [dim(data.type)],
    [dim(data.visibility)],
    data.lifecycleState === "active"
      ? [dim("active")]
      : [{ text: data.lifecycleState, tone: "warn" }],
  ]);

const archivedOn = (archival: ArchivalView): string => `Archived on ${day(archival.archivedAt)}`;

const deprecatedOn = (deprecation: DeprecationView): string =>
  `Deprecated on ${day(deprecation.deprecatedAt)}`;

const replacementText = (deprecation: DeprecationView): Text | undefined => {
  const replacement = deprecation.replacement;
  if (replacement === undefined) return undefined;
  if (replacement.status === "available") return replacement.fqn;
  return [
    ...(replacement.fqn === undefined ? [] : [{ text: `${replacement.fqn} ` }]),
    dim(replacement.fqn === undefined ? "unavailable or not visible" : "(unavailable)"),
  ];
};

const versionsText = (data: ViewDocument): Text => {
  const versions = data.versions.map((entry) => entry.version);
  if (versions.length === 0) return ABSENT;
  return versions.length <= LISTED_VERSIONS
    ? versions.join(", ")
    : [
        { text: `${versions.slice(0, LISTED_VERSIONS).join(", ")} ` },
        dim(`(${String(versions.length)} total)`),
      ];
};

/** The next action must be viable for the current deprecation reason. */
const nextAction = (data: ViewDocument): FailureSuggestedAction => {
  const deprecation = data.deprecation;
  if (deprecation === null) return { description: "Install this extension", cmd: data.install };
  if (
    deprecation.reason === "obsolete" ||
    (deprecation.reason === "superseded" && deprecation.replacement.status === "available")
  ) {
    return {
      description: "Preview migration",
      invocation: {
        command: ["migrate"],
        arguments: [
          recoveryPositional(publicRecoveryValue(data.fqn)),
          recoverySwitch("--preview", true),
        ],
      },
    };
  }
  return deprecation.reason === "superseded"
    ? { description: "The replacement is unavailable; axm migrate cannot proceed yet" }
    : { description: "Choose a successor manually; axm migrate cannot choose one" };
};

/**
 * `axm view` as a detail page: the identity line with its aside, the
 * description, a deprecation notice when there is one, the facts as fields,
 * and the one command worth copying.
 */
export const viewPageDoc = (data: ViewDocument): Lines => {
  const archival = data.archival;
  const deprecation = data.deprecation;
  const replacement = deprecation === null ? undefined : replacementText(deprecation);
  const fields: ReadonlyArray<Field> = [
    { label: "Owner", value: data.owner },
    { label: "Latest", value: data.latest?.version ?? ABSENT },
    { label: "Versions", value: versionsText(data) },
    ...(data.hook === undefined
      ? []
      : [
          {
            label: "Hook evidence",
            value: "Published static facts; native invocation not observed",
          },
          {
            label: "Required behavior",
            value: Object.entries(data.hook.manifest.bindings)
              .map(
                ([id, requirement]) =>
                  `${id} ${requirement.event} (${requirement.effects.join(", ") || "observe"}), ${requirement.coverage} coverage, ${requirement.onFailure} on failure`,
              )
              .join("; "),
          },
          {
            label: "Implementations",
            value: data.hook.manifest.implementations
              .map(
                (implementation) =>
                  `${implementation.id} (${implementation.protocol}): ${implementation.bindings.map((binding) => `${binding.event}${binding.matcher === undefined ? "" : ` [${binding.matcher}]`}`).join(", ")}`,
              )
              .join("; "),
          },
          {
            label: "Prospective activation",
            value:
              data.hook.agentOutputStatuses
                .map((outcome) => `${outcome.agentId}: ${outcome.reason}`)
                .join("; ") || "No workspace agents configured",
          },
        ]),
  ];
  return [
    textFormat.headline({
      tone: "neutral",
      text: extensionTitle(data.type, data.fqn),
      aside: identityAside(data),
    }),
    ...(data.description === undefined || data.description.length === 0
      ? []
      : [textFormat.paragraph({ text: data.description })]),
    ...(archival === null
      ? []
      : [
          textFormat.callout({
            tone: "warn",
            title: archivedOn(archival),
            ...(archival.message === undefined
              ? {}
              : { children: [textFormat.paragraph({ text: archival.message })] }),
          }),
        ]),
    ...(deprecation === null
      ? []
      : [
          textFormat.callout({
            tone: "warn",
            title: deprecatedOn(deprecation),
            aside: factParts([deprecation.reason]),
            children: [
              ...(deprecation.message === undefined
                ? []
                : [textFormat.paragraph({ text: deprecation.message })]),
              ...(replacement === undefined
                ? []
                : [textFormat.fields({ fields: [{ label: "Replacement", value: replacement }] })]),
              ...suggestionsDoc([nextAction(data)]),
            ],
          }),
        ]),
    textFormat.fields({ fields }),
    ...(deprecation === null ? suggestionsDoc([nextAction(data)]) : []),
  ];
};
