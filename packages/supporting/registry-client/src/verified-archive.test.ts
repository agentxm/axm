import { expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { sha512Integrity } from "@agentxm/host-primitives";
import { VerifiedArchive } from "./verified-archive.js";

it.effect("covers only the checked buffer instance and integrity", () =>
  Effect.gen(function* () {
    const bytes = new Uint8Array([1, 2, 3]);
    const integrity = sha512Integrity(bytes);
    const verified = Option.getOrThrow(yield* VerifiedArchive.check(bytes, integrity));

    expect(verified.covers(bytes, integrity)).toBe(true);
    expect(verified.covers(bytes.slice(), integrity)).toBe(false);
    expect(verified.covers(bytes, sha512Integrity(new Uint8Array([9])))).toBe(false);
  }),
);
