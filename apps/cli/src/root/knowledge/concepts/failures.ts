import * as Effect from "effect/Effect";

import {
  KnowledgeConceptCorpusChangingFailureSchema,
  KnowledgeConceptCursorFailureSchema,
} from "@agentxm/workspace-features/knowledge-query";

import { emitResult, errorDoc } from "../../../screen/index.js";

import { ExitCode } from "../../../app-error/index.js";
import type { ResultVerdict } from "../../../cli-runtime/result-completion.js";

export const knowledgeQueryCompletion = (outcome: string): ResultVerdict => ({
  outcome: "completed",
  exitCode:
    outcome === "corpus-changing" || outcome === "cursor-expired" || outcome === "revision-changed"
      ? ExitCode.Conflict
      : ExitCode.Success,
});

const failWithConflict = Effect.fnUntraced(function* (output: {
  readonly outcome: "failed";
  readonly reason: "corpus-changing" | "cursor-expired";
}) {
  const schema =
    output.reason === "cursor-expired"
      ? KnowledgeConceptCursorFailureSchema
      : KnowledgeConceptCorpusChangingFailureSchema;
  return yield* emitResult(output, schema, () =>
    errorDoc(
      output.reason === "cursor-expired"
        ? "Knowledge cursor expired; restart the query"
        : "Knowledge corpus kept changing; retry after updates finish",
    ),
  );
});

export const failKnowledgeCursorExpired = () =>
  failWithConflict({ outcome: "failed", reason: "cursor-expired" });

export const failKnowledgeCorpusChanging = () =>
  failWithConflict({ outcome: "failed", reason: "corpus-changing" });
