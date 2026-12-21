import { describe, expect, it } from "@effect/vitest";
import * as Result from "effect/Result";

import { queryFromRequest } from "./request.js";

describe("Search expression validation", () => {
  for (const expression of ["", "  ", "!!!", '""', '"unterminated', 'literal:""'])
    it(JSON.stringify(expression), () => {
      const result = queryFromRequest({ scope: "project", expression });
      expect(Result.isFailure(result) && result.failure._tag).toBe("KnowledgeRequestInvalid");
    });
});
