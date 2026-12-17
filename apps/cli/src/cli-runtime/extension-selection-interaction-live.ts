import { Prompt } from "effect/cli";
import * as Arr from "effect/Array";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

import {
  extensionTypePluralLabels,
  extensionTypeSentenceLabels,
  extensionTypeToPlural,
} from "@agentxm/extension-model/unstable/extensions";
import { redactCredentialText } from "@agentxm/host-primitives";
import {
  credentialFreeLocatorRecoveryValue,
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
  choiceDescription,
  count,
  headlineDoc,
  list,
  multiSelectHelp,
  multiSelectOptions,
  Output,
  writeNote,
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

// Source discovery already gives duplicate folders distinct installation keys.
const skillFolder = ({ sourcePath, name }: InstallSelectionCandidate) =>
  sourcePath?.split("/").at(-1) ?? name;

/** Keep Pack contents visible even when Effect moves focus to another choice. */
const candidateChoices = (
  candidates: ReadonlyArray<InstallSelectionCandidate>,
  byType: boolean,
  columns: number,
  theme: Prompt.Theme,
) => {
  const packs = candidates.filter(({ brings }) => brings.length > 0);
  const skills = Arr.groupBy(
    candidates.filter(({ type }) => type === "skill"),
    skillFolder,
  );
  return candidates.map((candidate): Prompt.SelectChoice<InstallSelectionCandidate> => {
    const { type, name, group, brings, description } = candidate;
    const folder = Option.getOrUndefined(group);
    const qualified =
      (skills[skillFolder(candidate)]?.length ?? 0) > 1 ? candidate.sourcePath : undefined;
    const label = qualified?.replace(/\p{Cc}/gu, "?") ?? name;
    const heading = byType ? extensionTypePluralLabels[extensionTypeToPlural[type]] : undefined;
    const identity = heading === undefined ? label : `${heading}/${label}`;
    const title =
      brings.length === 0 ? identity : `${identity} includes ${brings.map(memberLabel).join(", ")}`;
    const includedBy = packs
      .filter((pack) => pack.brings.some((member) => member.type === type && member.name === name))
      .map(memberLabel);
    const detail = [
      ...(folder === undefined || qualified !== undefined ? [] : [`[${folder}]`]),
      ...(includedBy.length === 0 ? [] : [`[in ${list(includedBy)}]`]),
      ...Option.toArray(description),
    ].join(" ");
    return {
      title,
      value: candidate,
      description: choiceDescription(title, detail, columns, theme),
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
  return ` in ${list([...sizes].map(([group, size]) => `${group} (${String(size)})`))}`;
};

/** One question across all offered types, with the same subject in unattended guidance. */
export const extensionSelection = (
  candidates: ReadonlyArray<InstallSelectionCandidate>,
  { rows, columns }: TerminalSize,
  theme: Prompt.Theme,
) => {
  const types = [...new Set(candidates.map(({ type }) => type))];
  const [first] = types;
  const single =
    types.length === 1 && first !== undefined ? extensionTypePresentation(first) : undefined;
  const noun = single?.noun ?? { singular: "extension", plural: "extensions" };
  const flag = single === undefined ? "their per-type flags" : `--${single.selectorFlag}`;
  const message = `Select ${noun.plural} to install`;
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
  const summary =
    single === undefined ? offered : offered + groupSummary(candidates).replace(/\p{Cc}/gu, "?");
  return {
    summary,
    prompt: Prompt.MultiSelect({
      ...multiSelectOptions(message, count(candidates.length, noun.singular, noun.plural), rows),
      min: 1,
      choices: candidateChoices(candidates, single === undefined, columns, theme),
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
      select: (candidates: ReadonlyArray<InstallSelectionCandidate>, source: string) =>
        Effect.gen(function* () {
          const { prompt, guard, summary } = extensionSelection(
            candidates,
            yield* screen.facts,
            screen.promptTheme,
          );
          const locator = credentialFreeLocatorRecoveryValue(source);
          const resolved =
            locator._tag === "Public" && !/\p{Cc}/u.test(locator.value)
              ? `Resolved ${redactCredentialText(locator.value)}`
              : "Resolved install source";
          yield* writeNote(screen, [
            ...(screen.quiet ? [] : headlineDoc("ok", resolved)),
            ...headlineDoc("ok", `Found ${summary}`),
            ...headlineDoc("dim", multiSelectHelp(screen.promptTheme)),
          ]);
          return yield* ask(screen, prompt, guard);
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
