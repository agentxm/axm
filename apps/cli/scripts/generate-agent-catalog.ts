import { runGeneration, writeGenerated } from "./generation.js";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import {
  AGENTS,
  AgentCatalogReferenceSchema,
  makeAgentCatalogReference,
} from "@agentxm/extension-model/unstable/agent-capabilities";

const generate = Effect.gen(function* () {
  const catalog = yield* Schema.decodeUnknownEffect(AgentCatalogReferenceSchema, {
    onExcessProperty: "error",
  })(makeAgentCatalogReference(AGENTS));
  yield* writeGenerated(
    "site-content/__generated__/agent-catalog/agent-catalog.json",
    JSON.stringify(catalog),
    "json",
  );
});

runGeneration(generate);
