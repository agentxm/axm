import { describe, expect, it } from "vitest";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

import {
  makeOperationResult,
  operationPresentation,
  type JobStepArtifact,
} from "@agentxm/workspace-kernel/operations";

import { PlanResultSchema, toPlanResult } from "./operation-output.js";
import { operationDoc, planDoc } from "./operation-view.js";
import { paintText } from "./screen/paint-text.js";

const PATH = "agent_extensions/registry/@acme/skills/review/CHANGELOG.md";

const updated = (over: Partial<JobStepArtifact> = {}): JobStepArtifact => ({
  path: "agent_extensions/registry/@acme/skills/review",
  scope: "project",
  change: "updated",
  previousVersion: "1.0.0",
  version: "1.2.0",
  ...over,
});

const presentation = operationPresentation(
  { imperative: "update", past: "Updated", gerund: "Updating" },
  "skill",
);

const settle = (
  artifact: JobStepArtifact,
  mode: "preview" | "apply",
  unit = { id: "skill:review", label: "skills/review" },
) =>
  makeOperationResult({
    name: "Update extensions",
    description: Option.none(),
    presentation,
    mode,
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units: [
      {
        ...unit,
        state: mode === "apply" ? "committed" : "ready",
        proposal: "updated",
        artifact,
      },
    ],
  });

/** Painted text with prose wrapping undone, so a wrapped line reads whole. */
const receipt = (artifact: JobStepArtifact, unit?: Parameters<typeof settle>[2]) =>
  paintText(operationDoc(settle(artifact, "apply", unit), { verbosity: "normal" }), {
    width: 160,
    colors: false,
  })
    .join("\n")
    .replace(/\s+/gu, " ");

describe("The update changelog pointer", () => {
  it.each([
    [["1.2.0", "1.1.0"], `CHANGELOG.md has entries for 1.2.0, 1.1.0: ${PATH}`],
    [[], `CHANGELOG.md has no entries after 1.0.0: ${PATH}`],
  ] as const)("prints one line for versions %j", (versions, line) => {
    const text = receipt(updated({ changelog: { path: PATH, versions } }));
    expect(text).toContain(line);
    expect(text.match(/CHANGELOG\.md has/gu)).toHaveLength(1);
  });

  it("prints the line under a pack member's row", () => {
    const text = receipt(
      {
        path: "agent_extensions/registry/@acme/packs/tools",
        scope: "project",
        change: "updated",
        previousVersion: "1.0.0",
        version: "1.2.0",
        members: [
          {
            id: "skill:review",
            label: "skills/review",
            changed: true,
            artifact: updated({ changelog: { path: PATH, versions: ["1.2.0"] } }),
          },
        ],
      },
      { id: "pack:@acme/tools", label: "@acme/packs/tools" },
    );
    expect(text).toContain(`CHANGELOG.md has entries for 1.2.0: ${PATH}`);
  });

  it("prints nothing for a row without a pointer or in a preview", () => {
    expect(receipt(updated())).not.toContain("CHANGELOG.md");
    const preview = paintText(planDoc(settle(updated(), "preview"), { verbosity: "normal" }), {
      width: 160,
      colors: false,
    }).join("\n");
    expect(preview).not.toContain("CHANGELOG.md");
  });

  it("carries the optional field in machine output", () => {
    const result = Schema.decodeUnknownSync(PlanResultSchema)(
      toPlanResult(settle(updated({ changelog: { path: PATH, versions: ["1.2.0"] } }), "apply")),
    );
    expect(result.contract).toBe("plan-result-v4");
    expect(result.units[0]?.artifact?.changelog).toEqual({ path: PATH, versions: ["1.2.0"] });
    const without = Schema.decodeUnknownSync(PlanResultSchema)(
      toPlanResult(settle(updated(), "apply")),
    );
    expect(without.units[0]?.artifact).not.toHaveProperty("changelog");
  });
});
