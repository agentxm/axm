import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";

import { KNOWLEDGE_DISCOVERY_CAPABILITIES } from "../knowledge-capabilities.js";
import { checkTraversalDepth } from "../query/request.js";

const maximumDepth = KNOWLEDGE_DISCOVERY_CAPABILITIES.limits.maximumTraversalDepth;

describe("Relationship traversal bounds", () => {
  for (const depth of [0, maximumDepth + 1, 1.5])
    it(String(depth), () => {
      const result = checkTraversalDepth(depth);
      expect(Result.isFailure(result) && result.failure._tag).toBe("KnowledgeRequestInvalid");
    });

  for (const depth of [1, maximumDepth])
    it(`accepts ${String(depth)}`, () => {
      expect(Result.getOrThrow(checkTraversalDepth(depth))).toBe(depth);
    });
});
