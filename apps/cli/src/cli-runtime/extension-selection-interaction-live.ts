import { Prompt } from "effect/cli";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import {
  extensionTypePluralLabels,
  extensionTypeSentenceLabels,
  extensionTypeToPlural,
} from "@agentxm/extension-model/unstable/extensions";
import {
  InstallSelectionCancelled,
  InstallSelectionInteraction,
  InstallSelectionUnavailable,
  type InstallSelectionCandidate,
  type InstallSelectionMember,
} from "@agentxm/workspace-kernel/operations";

import { makeAppError } from "../app-error/index.js";
import { extensionTypePresentation } from "../root/extension-type-presentation.js";
import {
  ask,
  askFailureFields,
  count,
  multiSelectOptions,
  Output,
  truncateLine,
  type AskFailure,
  type TerminalSize,
} from "../screen/index.js";

const selectionUnavailable = (error: AskFailure) => {
  const { category, ...fields } = askFailureFields(error, {
    configuration: "Interaction configuration could not be read.",
    output: "The selection could not be displayed.",
  });
  return new InstallSelectionUnavailable({ cause: makeAppError({ code: category, ...fields }) });
};

const memberLabel = ({ type, name }: InstallSelectionMember) =>
  `${extensionTypeSentenceLabels[type]} ${name}`;

/** Keep Pack contents visible even when Effect moves focus to another choice. */
const candidateChoices = (
  candidates: ReadonlyArray<InstallSelectionCandidate>,
  byType: boolean,
  columns: number,
) => {
  const packs = candidates.filter(({ brings }) => brings.length > 0);
  return candidates.map((candidate): Prompt.SelectChoice<InstallSelectionCandidate> => {
    const { type, name, group, brings, description } = candidate;
    const heading = byType
      ? extensionTypePluralLabels[extensionTypeToPlural[type]]
      : Option.getOrUndefined(group);
    const label = heading === undefined ? name : `${heading}/${name}`;
    const includedBy = packs
      .filter((pack) => pack.brings.some((member) => member.type === type && member.name === name))
      .map(memberLabel);
    return {
      title:
        brings.length === 0 ? label : `${label} includes ${brings.map(memberLabel).join(", ")}`,
      value: candidate,
      description: [
        ...(includedBy.length === 0 ? [] : [`in ${includedBy.join(", ")}`]),
        ...Option.toArray(description).map((text) =>
          truncateLine(text.replace(/\s+/gu, " ").trim(), columns * 2, "..."),
        ),
      ].join(", "),
    };
  });
};

const groupSummary = (candidates: ReadonlyArray<InstallSelectionCandidate>) => {
  const sizes = new Map<string, number>();
  for (const { group } of candidates) {
    if (Option.isSome(group)) sizes.set(group.value, (sizes.get(group.value) ?? 0) + 1);
  }
  if (sizes.size <= 1) return "";
  if (sizes.size > 4) return ` in ${String(sizes.size)} groups`;
  return `  ${[...sizes].map(([group, size]) => `${group} (${String(size)})`).join(", ")}`;
};

/** One question across all offered types, with the same subject in unattended guidance. */
export const extensionSelection = (
  candidates: ReadonlyArray<InstallSelectionCandidate>,
  { rows, columns }: TerminalSize,
) => {
  const types = [...new Set(candidates.map(({ type }) => type))];
  const [first] = types;
  const single =
    types.length === 1 && first !== undefined ? extensionTypePresentation(first) : undefined;
  const noun = single?.noun ?? { singular: "extension", plural: "extensions" };
  const flag = single === undefined ? "their per-type flags" : `--${single.selectorFlag}`;
  const message = `Select at least one ${noun.singular}`;
  const offered = types
    .map((type) => {
      const { singular, plural } = extensionTypePresentation(type).noun;
      return count(
        candidates.filter((candidate) => candidate.type === type).length,
        singular,
        plural,
      );
    })
    .join(", ");
  const summary = single === undefined ? offered : offered + groupSummary(candidates);
  return {
    prompt: Prompt.MultiSelect({
      ...multiSelectOptions(`${summary}\n${message}`, rows),
      min: 1,
      choices: candidateChoices(candidates, single === undefined, columns),
    }),
    guard: {
      message,
      guidance: `Name the ${noun.plural} with ${flag}, take them all with --all, or rerun without --json.`,
    },
  };
};

export const InstallSelectionLive = Layer.effect(InstallSelectionInteraction)(
  Effect.gen(function* () {
    const screen = yield* Output;
    return {
      select: (candidates: ReadonlyArray<InstallSelectionCandidate>) =>
        Effect.flatMap(screen.facts, (size) => {
          const { prompt, guard } = extensionSelection(candidates, size);
          return ask(screen, prompt, guard);
        }).pipe(
          Effect.mapError((error) =>
            error._tag === "QuestionCancelled"
              ? new InstallSelectionCancelled({ message: error.message })
              : selectionUnavailable(error),
          ),
        ),
    };
  }),
);
