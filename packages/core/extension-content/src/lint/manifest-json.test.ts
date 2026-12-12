import { expect, it } from "@effect/vitest";
import * as Schema from "effect/Schema";
import { expectTypeOf } from "vitest";
import {
  isManifestJsonParseFailure,
  makeManifestJsonParseFailure,
  type ManifestJsonParseFailure,
  schemaDecodeFindings,
} from "./index.js";

it("only narrows parse failures with a usable file name", () => {
  const input: unknown = makeManifestJsonParseFailure("pack.json");
  expect(isManifestJsonParseFailure({ _tag: "ManifestJsonParseFailure" })).toBe(false);
  expect(isManifestJsonParseFailure({ _tag: "ManifestJsonParseFailure", file: 1 })).toBe(false);
  if (!isManifestJsonParseFailure(input)) throw new Error("Expected a parse failure");
  expectTypeOf(input).toEqualTypeOf<ManifestJsonParseFailure>();
  const findings = schemaDecodeFindings("pack/schema", "error", input.file, Schema.String, input);
  expect(findings[0]?.message).toContain("pack.json");
  expect(findings[0]?.message).toContain("invalid JSON");
});
