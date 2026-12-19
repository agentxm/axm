import * as textFormat from "./paint-text.js";
import type { FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

import type { Lines, SummaryPart, Text, Tone } from "./doc.js";
import type { SuggestionOptions } from "./output.js";
import { emphatic, normalizeSuggestions } from "./presenter-helpers.js";

export const paragraphDoc = (message: Text): Lines => [textFormat.paragraph({ text: message })];

export const headingDoc = (title: string, body: Lines = []): Lines => [
  textFormat.captioned(textFormat.paragraph({ text: emphatic(title), inset: "line" }), body),
];

export const detailDoc = (text: string): Lines => [
  textFormat.paragraph({ text, tone: "dim", inset: "line" }),
];

/** Semantic facts an aside or summary asks the active glyph set to join. */
export const factParts = (values: ReadonlyArray<Text | undefined>): ReadonlyArray<SummaryPart> =>
  values.filter((value): value is Text => value !== undefined).map((text) => ({ text }));

export const headlineDoc = (tone: Tone, message: string): Lines => [
  textFormat.headline({ tone, text: message }),
];

/** Completed discovery steps have a success mark and ordinary text. */
export const discoveryDoc = (message: Text, aside?: ReadonlyArray<SummaryPart>): Lines => [
  textFormat.headline({
    tone: "ok",
    text: typeof message === "string" ? [{ text: message, tone: "neutral" }] : message,
    ...(aside ? { aside } : {}),
  }),
];

export const suggestionsDoc = (
  suggestions: ReadonlyArray<FailureSuggestedAction> | undefined,
  options?: SuggestionOptions,
): Lines => {
  const visible = normalizeSuggestions(suggestions, options);
  return visible.length === 0 ? [] : [textFormat.next({ actions: visible })];
};

export const successDoc = (message: string, options?: SuggestionOptions): Lines => [
  textFormat.headline({ tone: "ok", text: message }),
  ...suggestionsDoc(options?.suggestions, options),
];

export const errorDoc = (message: string, options?: SuggestionOptions): Lines => [
  ...headlineDoc("error", message),
  ...suggestionsDoc(options?.suggestions, options),
];
