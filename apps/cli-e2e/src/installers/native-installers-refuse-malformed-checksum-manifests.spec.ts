import * as fs from "node:fs";
import * as path from "node:path";
import * as Effect from "effect/Effect";
import { describe, expect, it } from "@effect/vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { withNativeInstallerFixture } from "../test-support/native-installer-fixture.js";

export const specification = defineSpecification({
  requirement: "system/installability/native-installers-refuse-malformed-checksum-manifests",
  title: "Native installers refuse a malformed checksum manifest",
  statement:
    "When any entry of the release checksum manifest is malformed, the shell and PowerShell installers shall refuse installation without creating or replacing the installed executable, even when the selected artifact's own entry is valid.",
  class: "quality",
  characteristic: "installability",
  role: "experience",
  goals: ["trustworthy-distribution"],
  boundary: "process",
  boundaryRationale:
    "The actual shell installer downloads checksum-valid artifact bytes and a manifest whose other entry is not a digest; its exit status, diagnostic, and filesystem readback establish whether installation was refused.",
  methods: ["example"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
  limitations: [
    {
      limitation:
        "The PowerShell installer's manifest validation is not executed by these examples, which run only the shell installer; its conformance is unverified.",
      retirementCondition:
        "Exercise the PowerShell installer on Windows with the same malformed manifest.",
    },
  ],
});

describe.skipIf(process.platform === "win32")("Malformed checksum manifests", () => {
  it.effect("refuses a manifest whose other entry is malformed before installing", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const result = await fixture.install({ malformedManifestEntry: true });
        expect(result.exitCode).not.toBe(0);
        expect(result.stderr).toContain("SHA256SUMS contains a malformed entry");
        expect(fs.existsSync(path.join(fixture.userHome, ".axm", "bin", "axm"))).toBe(false);
      }, signal),
    ),
  );

  it.effect("keeps the installed executable when a later manifest is malformed", () =>
    Effect.promise((signal) =>
      withNativeInstallerFixture(async (fixture) => {
        const initial = await fixture.install();
        expect(initial.exitCode, initial.stdout + initial.stderr).toBe(0);
        const result = await fixture.install({ malformedManifestEntry: true });
        expect(result.exitCode).not.toBe(0);
        expect(fs.readFileSync(path.join(fixture.userHome, ".axm", "bin", "axm"))).toEqual(
          fixture.executable,
        );
      }, signal),
    ),
  );
});
