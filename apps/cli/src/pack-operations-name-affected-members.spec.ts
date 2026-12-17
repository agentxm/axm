import { describe, expect, it } from "vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { defineSpecification } from "@agentxm/specification-metadata";
import {
  makeOperationResolution,
  operationPresentation,
  type JobStepArtifact,
  type OperationPresentation,
  type Plan,
} from "@agentxm/workspace-kernel/operations";

import { operationDoc, planDoc } from "./operation-view.js";
import { paintText } from "./screen/paint-text.js";

export const specification = defineSpecification({
  requirement: "cli/pack-operations-name-affected-members",
  title: "Pack changes distinguish membership edits, package removals and retained extensions",
  statement:
    "A preview and its successful receipt shall count changed members when editing a pack and count packs and distinct departing members when uninstalling packs. They shall identify each affected pack and member, distinguish retained members from removals, and explain which remaining packs require an extension that an uninstall keeps.",
  class: "functional",
  role: "experience",
  goals: ["extension-adoption", "workspace-intent-fidelity"],
  boundary: "memory",
  boundaryRationale:
    "The count and the identities visible in human output depend on the planned and settled artifacts. Reachability and actual withdrawals belong to the uninstall feature.",
  methods: ["example", "decision-table"],
  derivedFrom: ["cli/uninstall/removes-direct-route-and-recomputes-reachability"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const output = (presentation: OperationPresentation, artifact: JobStepArtifact) => {
  const label = "skills/review";
  const description = Option.none<string>();
  const name = presentation.verb.imperative;
  const run = Effect.succeed({ result: "success" as const, message: name, artifact });
  const plan: Plan = {
    _tag: "Plan",
    name,
    presentation,
    description,
    jobs: [{ concurrency: 1, steps: [{ label, readiness: "ready", artifact, run }] }],
  };
  const result = makeOperationResolution({
    name,
    presentation,
    description,
    mode: "apply",
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units: [
      {
        id: "one",
        label,
        state: artifact.change === "unchanged" ? "unchanged" : "committed",
        artifact,
      },
    ],
  });
  const render = (doc: ReturnType<typeof planDoc>) =>
    paintText(doc, { width: 120, colors: false }).join("\n");
  return {
    preview: render(planDoc(plan, { mode: "preview", verbosity: "normal" })),
    receipt: render(operationDoc(result, { verbosity: "normal" })),
  };
};

const uninstall = { imperative: "uninstall", past: "Uninstalled", gerund: "Uninstalling" };

describe("Pack operations", () => {
  it.each([
    { imperative: "add", past: "Added", gerund: "Adding", direction: "to" },
    { imperative: "remove", past: "Removed", gerund: "Removing", direction: "from" },
  ])("counts the members in a packs $imperative edit", (verb) => {
    const { preview, receipt } = output(operationPresentation(verb, "pack"), {
      path: "packs/tools/pack.json",
      scope: "project",
      change: "updated",
      packMembership: {
        pack: "@acme/packs/tools",
        members: ["@acme/skills/review", "@acme/rules/style"].map((member) =>
          verb.imperative === "add"
            ? { member, before: null, after: "^1.0.0" }
            : { member, before: "^1.0.0", after: null },
        ),
      },
    });
    expect(preview).toContain(
      `Would ${verb.imperative} 2 members ${verb.direction} @acme/packs/tools`,
    );
    expect(receipt).toContain(`${verb.past} 2 members ${verb.direction} @acme/packs/tools`);
    for (const text of [preview, receipt]) {
      expect(text).toContain("@acme/skills/review");
      expect(text).toContain("@acme/rules/style");
    }
  });

  it("counts overlapping closures once and distinguishes members that stay", () => {
    const { preview, receipt } = output(operationPresentation(uninstall, "pack"), {
      path: "axm.lock",
      scope: "project",
      change: "removed",
      packWithdrawal: [
        {
          pack: "@acme/packs/team",
          registrationOnly: false,
          removedMembers: ["@acme/rules/style"],
          retainedMembers: ["@acme/skills/review"],
        },
        {
          pack: "@acme/packs/tools",
          registrationOnly: false,
          removedMembers: ["@acme/rules/style"],
          retainedMembers: [],
        },
      ],
    });
    expect(preview).toContain("Would uninstall 2 packs and 1 exclusive member");
    expect(receipt).toContain("Uninstalled 2 packs and 1 exclusive member");
    for (const text of [preview, receipt]) {
      expect(text).toContain("@acme/packs/team");
      expect(text).toContain("@acme/packs/tools");
      expect(text).toContain("@acme/rules/style");
      expect(text).toMatch(/@acme\/skills\/review\s+(?:keep|kept)/u);
    }
  });

  it("explains a skill kept by a pack even when nothing changed", () => {
    const { preview, receipt } = output(operationPresentation(uninstall, "skill"), {
      path: "axm.json",
      scope: "project",
      change: "unchanged",
      retainedByPacks: ["@acme/packs/team"],
    });
    expect(preview).toContain("Would keep skills/review");
    expect(receipt).toContain("Kept skills/review");
    for (const text of [preview, receipt]) expect(text).toContain("Required by @acme/packs/team");
  });
});
