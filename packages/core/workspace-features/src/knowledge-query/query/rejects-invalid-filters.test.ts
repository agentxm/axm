import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";

import { queryFromRequest } from "./request.js";

describe("Query filter validation", () => {
  const cases = [
    { fields: ["unknown=value"] },
    { fields: ["title="] },
    { properties: ["producer/name=value"] },
    { properties: ["/producer/~2name=value"] },
    { metadata: ["unknown=value"] },
    { lifecycle: ["status~=active"] },
    { lifecycle: ["unknown=value"] },
    { tags: [""] },
    { bundle: "" },
    { status: "" },
  ];
  for (const invalid of cases)
    it(JSON.stringify(invalid), () => {
      const result = queryFromRequest({ scope: "project", ...invalid });
      expect(Result.isFailure(result) && result.failure._tag).toBe("KnowledgeRequestInvalid");
    });
});
