import { expect, it } from "@effect/vitest";
import { parseKnowledgeSearchQuery, tokenizeKnowledgeSearchText } from "./index.js";

it("uses the same Unicode and code boundaries in indexed text and quoted phrases", () => {
  const tokens = tokenizeKnowledgeSearchText("readHTTP2 Straße");
  expect(tokens).toEqual(["read", "http", "2", "strasse"]);
  expect(parseKnowledgeSearchQuery('"readHTTP2 Straße" literal:readHTTP2')).toEqual({
    ok: true,
    query: {
      clauses: [
        { kind: "phrase", tokens },
        { kind: "literal", value: "readhttp2" },
      ],
    },
  });
  expect(parseKnowledgeSearchQuery('"readHTTP2')).toMatchObject({
    ok: false,
    detail: expect.stringContaining("closing quote"),
  });
});
