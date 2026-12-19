/**
 * The committed disposition ledger stays readable by the verdict, and every
 * `enforcement` pointer names a path that still exists, so an
 * engineering-policy disposition never points at enforcement that has moved
 * or been deleted.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import * as Schema from "effect/Schema";
import { describe, expect, it } from "vitest";

import { parseDispositionLedger } from "./specification-verdict-lib.js";

const repoRoot = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "..");
const ledgerText = fs.readFileSync(
  path.join(repoRoot, "specifications", "disposition-ledger.json"),
  "utf8",
);

const EnforcementEntries = Schema.Array(
  Schema.Struct({
    requirement: Schema.NonEmptyString,
    disposition: Schema.NonEmptyString,
    enforcement: Schema.optionalKey(Schema.NonEmptyString),
  }),
);

/** Each semicolon-separated pointer starts with a repository-relative path. */
const enforcementPaths = (enforcement: string): readonly string[] =>
  enforcement.split(";").map((pointer) => pointer.trim().split(/\s+/u)[0] ?? "");

describe("disposition ledger", () => {
  it("matches the schema the verdict reads", () => {
    expect(parseDispositionLedger(ledgerText).issues).toEqual([]);
  });

  it("points every enforcement entry at an engineering policy's existing paths", () => {
    const entries = Schema.decodeUnknownSync(EnforcementEntries)(JSON.parse(ledgerText));
    const pointers = entries.flatMap((entry) =>
      entry.enforcement === undefined
        ? []
        : enforcementPaths(entry.enforcement).map((pointer) => ({
            requirement: entry.requirement,
            disposition: entry.disposition,
            pointer,
          })),
    );
    expect(pointers.length).toBeGreaterThan(0);
    expect(pointers.filter((entry) => entry.disposition !== "engineering-policy")).toEqual([]);
    expect(
      pointers.filter(
        (entry) => entry.pointer === "" || !fs.existsSync(path.join(repoRoot, entry.pointer)),
      ),
    ).toEqual([]);
  });
});
