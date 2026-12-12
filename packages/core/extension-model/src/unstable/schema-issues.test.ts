import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import { assert, expect, it } from "vitest";
import { formatSchemaIssuesToLines } from "./schema-issues.js";

it("retains array indices and nested field paths when limiting validation messages", () => {
  const entries = Schema.Array(Schema.Struct({ enabled: Schema.Boolean }));
  const result = Schema.decodeUnknownResult(entries)([{ enabled: 0 }, { enabled: 1 }], {
    errors: "all",
  });
  assert(Result.isFailure(result));
  const lines = formatSchemaIssuesToLines(result.failure.issue);
  expect(lines).toEqual([
    expect.stringMatching(/^0\.enabled: /u),
    expect.stringMatching(/^1\.enabled: /u),
  ]);
  expect(formatSchemaIssuesToLines(result.failure.issue, 1)).toEqual(lines.slice(0, 1));
  expect(formatSchemaIssuesToLines(result.failure.issue, 0)).toEqual([]);
});
