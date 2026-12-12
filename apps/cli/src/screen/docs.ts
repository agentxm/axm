import * as textFormat from "./paint-text.js";
import type { FailureSuggestedAction } from "@agentxm/workspace-kernel/operations";

import type { Lines, SummaryPart, Text, Tone } from "./doc.js";
import type { SuggestionOptions } from "./output.js";
import { normalizeSuggestions } from "./presenter-helpers.js";

export const paragraphDoc = (message: string): Lines => [textFormat.paragraph({ text: message })];

/** Semantic facts an aside or summary asks the active glyph set to join. */
export const factParts = (values: ReadonlyArray<Text | undefined>): ReadonlyArray<SummaryPart> =>
  values.filter((value): value is Text => value !== undefined).map((text) => ({ text }));

export const headlineDoc = (tone: Tone, message: string): Lines => [
  textFormat.headline({ tone, text: message }),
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
