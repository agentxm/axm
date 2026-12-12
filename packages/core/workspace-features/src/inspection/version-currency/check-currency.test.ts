import { describe, expect, it } from "@effect/vitest";
import * as Option from "effect/Option";
import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";
import { checkCurrency } from "./check-currency.js";
import * as Schema from "effect/Schema";
import { ExtensionIndexSchema } from "@agentxm/registry-protocol/unstable/registry/schema";

const v = decodeVersionSync;

const makeIndex = (versions: ReadonlyArray<string>) =>
  Schema.decodeUnknownSync(ExtensionIndexSchema)({
    name: "test-ext",
    owner: "@acme",
    type: "skill",
    publisherBindingId: "publisher",
    archival: null,
    deprecation: null,
    versions: versions.map((version) => ({
      version,
      published: "2025-01-01T00:00:00.000Z",
      integrity: "sha512-AAAA==",
    })),
  });

describe("checkCurrency", () => {
  it("returns update-available when a newer minor/patch version exists", () => {
    const index = makeIndex(["1.3.0", "1.2.0", "1.1.0"]);
    const result = checkCurrency(v("1.2.0"), Option.some("^1.0.0"), index);

    expect(result.status).toBe("update-available");
    expect(Option.getOrThrow(result.latestMatching)).toBe("1.3.0");
  });

  it("returns major-update-available when latest has a higher major version", () => {
    const index = makeIndex(["2.0.0", "1.2.0", "1.1.0"]);
    const result = checkCurrency(v("1.2.0"), Option.some("^1.0.0"), index);

    expect(result.status).toBe("major-update-available");
    expect(Option.getOrThrow(result.latestMatching)).toBe("1.2.0");
    expect(result.latestAvailable).toBe("2.0.0");
  });

  it("returns current when the installed version is newer than the registry latest", () => {
    const index = makeIndex(["0.2.2", "0.2.1"]);
    const result = checkCurrency(v("0.2.3"), Option.none(), index);

    expect(result.status).toBe("current");
  });
});
