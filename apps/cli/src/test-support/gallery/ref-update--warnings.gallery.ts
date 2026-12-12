import * as DateTime from "effect/DateTime";
import { releaseAgeDoc } from "../../operation-output.js";
import { operationDoc } from "../../operation-view.js";
import { galleryModule, stressWidths } from "./fixture.js";
import {
  aChangedUnit,
  anArtifact,
  anOperation,
  anUnchangedUnit,
  aPackMember,
  aUnit,
  updateVerb,
} from "./samples/builders.js";

const deprecated = (extensionRef: string, fqn: string, message?: string) => ({
  extensionRef,
  deprecation: {
    deprecatedAt: DateTime.makeUnsafe("2026-09-18T12:00:00Z"),
    reason: "superseded" as const,
    replacement: { status: "available" as const, fqn },
    ...(message === undefined ? {} : { message }),
  },
});
const pack = "@acme/packs/maintenance";
const result = anOperation({
  name: "Update configured extensions",
  verb: updateVerb,
  units: [
    aChangedUnit("@acme/knowledge/development", { previousVersion: "2.3.0", version: "2.4.0" }),
    aUnit(pack, {
      state: "committed",
      artifact: {
        ...anArtifact(pack, "updated", {
          version: "0.3.0",
          agents: ["claude-code", "codex", "opencode", "cursor"],
        }),
        members: [
          aPackMember("pack:@acme/maintenance", pack, "updated", "0.3.0"),
          aPackMember("rule:complexity", "rules/complexity", "unchanged", "0.1.0"),
          aPackMember("skill:prune", "skills/prune", "updated", "0.2.2"),
          aPackMember("skill:simplify", "skills/simplify", "updated", "0.2.1"),
        ],
      },
    }),
    {
      ...anUnchangedUnit("@acme/skills/audit", "0.1.0"),
      warnings: [
        deprecated(
          "@acme/skills/audit",
          "@acme/skills/review",
          "Review checks existing files without modifying them.",
        ),
      ],
    },
    {
      ...anUnchangedUnit("@acme/packs/dev", "0.3.0"),
      warnings: [
        deprecated("@acme/packs/dev", "@acme/packs/engineering"),
        deprecated("@acme/skills/dev", "@acme/skills/engineering"),
        deprecated("@acme/knowledge/dev", "@acme/knowledge/engineering"),
      ],
    },
    ...Array.from({ length: 25 }, (_, index) =>
      anUnchangedUnit(`@acme/skills/check-${String(index + 1)}`, "1.0.0"),
    ),
    ...["format", "sort", "lint"].map((name) =>
      aUnit(`@acme/skills/${name}`, { state: "skipped" }),
    ),
  ],
});
const releases = [
  ["@acme/knowledge/development", "2.4.0"],
  [pack, "0.3.0"],
  ["@acme/rules/complexity", "0.1.0"],
  ["@acme/skills/prune", "0.2.2"],
  ["@acme/skills/simplify", "0.2.1"],
] as const;
const releaseAgeBypasses = releases.map(([target, candidateVersion], index) => ({
  target,
  candidateVersion,
  reason: "minimum-release-age" as const,
  dependencyPath: index > 1 ? [pack, target] : [target],
  publishedAt: "2026-09-21T16:44:00Z",
  eligibleAt: "2026-09-22T16:44:00Z",
  minimumReleaseAgeSeconds: 86400,
  bypassCause: "exclude" as const,
  exemptionScope: "project" as const,
}));

export default galleryModule(
  ...(["normal", "verbose", "quiet", "debug"] as const).map((verbosity) => ({
    name: `ref-update--warnings-${verbosity}`,
    snapshotWidths: stressWidths,
    doc: operationDoc(result, {
      verbosity,
      project: "storefront",
      suggestions: [{ description: "Inspect installed extensions", cmd: "axm list" }],
      callouts: releaseAgeDoc(
        { command: ["update"], arguments: [] },
        { releaseAgeBypasses },
        {
          unsettled: new Set(),
          detailed: verbosity === "verbose" || verbosity === "debug",
        },
      ),
    }),
  })),
);
