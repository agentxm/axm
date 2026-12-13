import { withLiveOperation } from "../../../operation-lifecycle.js";
import * as Effect from "effect/Effect";
import { Command } from "effect/cli";

import {
  KnowledgeConceptCapabilitiesOutputSchema,
  reportKnowledgeDiscoveryCapabilities,
} from "@agentxm/workspace-features/knowledge-query";

import { emitResult } from "../../../screen/index.js";
import { withArgvTracking } from "../../../cli-runtime/index.js";
import {
  readOnlyCapabilities,
  withCommandCapabilities,
} from "../../shared/command-capabilities.js";

import { withRuntime, withWorkspace } from "../../../runtime.js";
import { scopeConfig } from "../flags.js";
import { knowledgeCorpusFailures } from "../knowledge-errors.js";
import { knowledgeQueryCompletion, failKnowledgeCorpusChanging } from "./failures.js";

const handleKnowledgeConceptCapabilities = Effect.fnUntraced(function* () {
  const result = yield* withLiveOperation(
    {
      name: "Inspect knowledge discovery",
      mode: "query",
    },
    reportKnowledgeDiscoveryCapabilities().pipe(
      Effect.catchTag(
        "KnowledgeCorpusUnavailable",
        knowledgeCorpusFailures.KnowledgeCorpusUnavailable,
      ),
    ),
    (result) => knowledgeQueryCompletion(result.outcome),
  );
  if (result.outcome === "corpus-changing") return yield* failKnowledgeCorpusChanging();
  const output = result.document;
  return yield* emitResult(
    output,
    KnowledgeConceptCapabilitiesOutputSchema,
    () =>
      `Knowledge discovery ${output.capabilities.contract}\nBundles  ${String(output.bundleCount)}\nConcepts ${String(output.conceptCount)}\nCorpus   ${output.corpusFingerprint}\n`,
  );
});

const capabilitiesConfig = { ...scopeConfig } as const;

export const capabilitiesCommand = Command.make("capabilities", capabilitiesConfig, ({ scope }) =>
  handleKnowledgeConceptCapabilities().pipe(withWorkspace(scope), withRuntime()),
).pipe(
  withArgvTracking(capabilitiesConfig),
  withCommandCapabilities(readOnlyCapabilities()),
  Command.withDescription("Report discovery capabilities and selected corpus identity"),
  Command.withExamples([
    {
      command: "axm knowledge concepts capabilities",
      description: "Inspect the discovery contract and selected corpus fingerprint",
    },
  ]),
);
