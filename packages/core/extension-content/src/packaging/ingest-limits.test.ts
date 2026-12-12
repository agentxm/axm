import { expect, it } from "@effect/vitest";
import * as Result from "effect/Result";
import {
  enforceArchiveContentType,
  enforceArchiveSizeLimit,
  enforceRequestSizeLimit,
} from "../index.js";

it("accepts a parameterized ZIP media type but requires an explicit type", () => {
  expect(Result.isSuccess(enforceArchiveContentType(" Application/ZIP ; version=1"))).toBe(true);
  for (const invalid of [undefined, "application/json"]) {
    expect(enforceArchiveContentType(invalid).pipe(Result.flip, Result.getOrThrow)._tag).toBe(
      "IngestUnsupportedContentTypeError",
    );
  }
});

it("checks archive bytes independently of the optional request length", () => {
  expect(Result.isSuccess(enforceRequestSizeLimit(undefined, 20))).toBe(true);
  expect(Result.isSuccess(enforceRequestSizeLimit(20, 20))).toBe(true);
  expect(Result.isSuccess(enforceArchiveSizeLimit(10, 10))).toBe(true);
  expect(enforceRequestSizeLimit(21, 20).pipe(Result.flip, Result.getOrThrow)).toMatchObject({
    code: "ingest_request_too_large",
    limit: 20,
    actual: 21,
  });
  expect(enforceArchiveSizeLimit(11, 10).pipe(Result.flip, Result.getOrThrow)).toMatchObject({
    code: "ingest_archive_too_large",
    limit: 10,
    actual: 11,
  });
});
