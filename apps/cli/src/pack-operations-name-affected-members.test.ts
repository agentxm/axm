import { describe, expect, it } from "vitest";
import * as Option from "effect/Option";

import {
  makeOperationResult,
  operationPresentation,
  type JobStepArtifact,
  type OperationPresentation,
} from "@agentxm/workspace-kernel/operations";

import { operationDoc, planDoc } from "./operation-view.js";
import { paintText } from "./screen/paint-text.js";
import { aPackMember } from "./test-support/gallery/samples/builders.js";

const renderOperation = (
  presentation: OperationPresentation,
  changes: ReadonlyArray<{ readonly label: string; readonly artifact: JobStepArtifact }>,
) => {
  const operation = {
    name: presentation.verb.imperative,
    presentation,
    description: Option.none<string>(),
  };
  const review = makeOperationResult({
    ...operation,
    mode: "preview",
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units: changes.map(({ label, artifact }) => ({
      id: label,
      label,
      state: "ready",
      proposal: artifact.change,
      artifact,
    })),
  });
  const result = makeOperationResult({
    ...operation,
    mode: "apply",
    atomicity: { declared: "closure-atomic", applied: "closure-atomic" },
    units: changes.map(({ label, artifact }) => ({
      id: label,
      label,
      state: artifact.change === "unchanged" ? "unchanged" : "committed",
      proposal: artifact.change,
      artifact,
    })),
  });
  const render = (doc: ReturnType<typeof planDoc>) =>
    paintText(doc, { width: 120, colors: false }).join("\n");
  return {
    preview: render(planDoc(review, { verbosity: "normal" })),
    receipt: render(operationDoc(result, { verbosity: "normal" })),
  };
};

const output = (presentation: OperationPresentation, artifact: JobStepArtifact) =>
  renderOperation(presentation, [{ label: "skills/review", artifact }]);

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

  it("counts an update shared by two packs once and excludes unchanged members", () => {
    const presentation = operationPresentation(
      { imperative: "update", past: "Updated", gerund: "Updating" },
      "pack",
    );
    const { preview, receipt } = renderOperation(
      presentation,
      ["team", "tools"].map((name) => ({
        label: `@acme/packs/${name}`,
        artifact: {
          path: `packs/${name}`,
          scope: "project",
          change: "updated",
          members: [
            aPackMember(`pack:@acme/${name}`, `@acme/packs/${name}`, "updated", "2.0.0"),
            aPackMember("skill:review", "@acme/skills/review", "updated", "2.0.0"),
            aPackMember("rule:style", "@acme/rules/style", "unchanged", "1.0.0"),
          ],
        },
      })),
    );
    expect(preview).toContain("Would update 3 extensions");
    expect(receipt).toContain("Updated 3 extensions");
    for (const text of [preview, receipt]) {
      expect(text.match(/2\.0\.0/gu)).toHaveLength(1);
      expect(text).toMatch(/shared\s+with @acme\/packs\/team/u);
      expect(text).toContain("@acme/packs/team");
      expect(text).toContain("@acme/packs/tools");
      expect(text).toContain("@acme/skills/review");
      expect(text).not.toContain("@acme/rules/style");
    }
  });

  it("names each kind of change when a pack update also adds members", () => {
    const presentation = operationPresentation(
      { imperative: "update", past: "Updated", gerund: "Updating" },
      "pack",
    );
    const { preview, receipt } = renderOperation(presentation, [
      {
        label: "@acme/packs/tools",
        artifact: {
          path: "packs/tools",
          scope: "project",
          change: "updated",
          members: [
            aPackMember("pack:@acme/tools", "@acme/packs/tools", "updated", "2.0.0"),
            aPackMember("skill:review", "@acme/skills/review", "updated", "2.0.0"),
            aPackMember("skill:triage", "@acme/skills/triage", "created", "1.0.0"),
          ],
        },
      },
    ]);
    expect(preview).toContain("Would install 1 and update 2 extensions");
    expect(receipt).toContain("Installed 1 and updated 2 extensions");
  });

  it("shows a migration's withdrawal once and names the remaining pack once", () => {
    const retainedMembers = ["@acme/skills/review", "@acme/skills/triage"];
    const artifact: JobStepArtifact = {
      path: "deprecated extensions",
      scope: "project",
      change: "updated",
      members: [
        {
          id: "1 pack",
          label: "1 pack",
          changed: true,
          artifact: {
            path: "axm.lock",
            scope: "project",
            change: "removed",
            packWithdrawal: [
              {
                pack: "@acme/packs/legacy",
                registrationOnly: false,
                removedMembers: ["@acme/skills/old"],
                retainedMembers,
              },
            ],
            retainedMemberOrigins: Object.fromEntries(
              retainedMembers.map((name) => [name, ["@acme/packs/team"]]),
            ),
          },
        },
      ],
    };
    const { preview, receipt } = output(
      operationPresentation({
        imperative: "migrate",
        past: "Migrated",
        gerund: "Migrating",
      }),
      artifact,
    );
    for (const text of [preview, receipt]) {
      expect(text).toMatch(/@acme\/packs\/legacy\s+remove/u);
      expect(text).toMatch(/@acme\/skills\/old\s+remove/u);
      for (const member of retainedMembers) expect(text).toContain(member);
      expect(text.match(/@acme\/packs\/team/gu)).toHaveLength(1);
      expect(text).not.toContain("deprecated extensions");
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
      expect(text.match(/@acme\/rules\/style\s+remove(?:d)?\b/gu)).toHaveLength(1);
      expect(text).toMatch(/@acme\/rules\/style\s+shared\s+with @acme\/packs\/team/u);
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
