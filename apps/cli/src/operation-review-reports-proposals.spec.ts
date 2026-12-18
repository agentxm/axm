import * as Option from "effect/Option";
import { describe, expect, it } from "vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import {
  makeOperationResult,
  operationPresentation,
  type UnitResult,
} from "@agentxm/workspace-kernel/operations";

import { operationDoc, planDoc } from "./operation-view.js";
import { asciiGlyphs } from "./screen/glyphs.js";
import { paintText, paragraph } from "./screen/paint-text.js";

export const specification = defineSpecification({
  requirement: "cli/operation-review-reports-proposals",
  title: "Preview and approval report the proposed changes and their limits",
  statement:
    "Human review before approval and in preview shall count only proposed material changes to eligible units, identify unknown, skipped, inapplicable and blocked work distinctly, and limit claims about unchanged resolutions to the evidence available. Preview and successful application shall identify each changed extension in the same order with its action, known version transition and applicable destination.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "Review and completion render the operation units directly. The resulting text exposes the counts, labels and reasons a person sees.",
  methods: ["example", "decision-table"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const operation = {
  atomicity: { declared: "closure-atomic", applied: "closure-atomic" } as const,
  name: "Update extensions",
  description: Option.some("Update configured extensions"),
  presentation: operationPresentation({
    imperative: "update",
    past: "Updated",
    gerund: "Updating",
    unchanged: "Nothing to update",
  }),
};
const review = (...units: ReadonlyArray<UnitResult<never>>) =>
  makeOperationResult({ ...operation, mode: "preview", units });
const paint = (doc: ReturnType<typeof planDoc>) =>
  paintText(doc, { width: 180, colors: false, glyphs: asciiGlyphs }).join("\n");
const steady: UnitResult<never> = {
  id: "skill:authored",
  label: "skills/authored",
  state: "ready",
  proposal: "unchanged",
};
const inline: UnitResult<never> = {
  id: "mcp-server:inline",
  label: "mcps/inline",
  state: "ready",
  proposal: "not-applicable",
  message: "Set up directly in axm.json, so there is no package to update",
};

describe("Review of a prepared update", () => {
  it("names reacquisition only when the classified update requested it", () => {
    const unit: UnitResult<never> = {
      ...steady,
      proposal: "updated",
      artifact: {
        change: "updated",
        scope: "project",
        path: ".agents/skills/authored",
        previousVersion: "1.2.0",
        version: "1.2.0",
      },
    };
    const candidate = review(unit);
    const options = {
      verbosity: "normal",
      invocation: {
        command: ["skills", "update"],
        arguments: [{ _tag: "Switch", flag: "--reinstall", enabled: true }],
      },
    } as const;
    const preview = paint(planDoc(candidate, options));
    const receipt = paint(
      operationDoc(
        { ...candidate, mode: "apply", units: [{ ...unit, state: "committed" }] },
        options,
      ),
    );
    expect(preview).toMatch(/Would reinstall[\s\S]*1\.2\.0\s+reinstall/u);
    expect(receipt).toMatch(/Reinstalled[\s\S]*1\.2\.0\s+reinstalled/u);
    expect(paint(planDoc(candidate, { verbosity: "normal" }))).not.toMatch(/reinstall/iu);
    for (const text of [preview, receipt]) expect(text.match(/1\.2\.0/gu)).toHaveLength(1);
  });
  it("carries the signed identities and versions from preview into the receipt", () => {
    const units = ["review", "triage"].map((name): UnitResult<never> => ({
      ...steady,
      id: "skill:" + name,
      label: "skills/" + name,
      proposal: "updated",
      artifact: {
        change: "updated",
        scope: "project",
        path: "agent_extensions/" + name,
        previousVersion: "1.1.0",
        version: name === "review" ? "1.2.0" : "1.1.0",
      },
    }));
    const candidate = review(...units);
    const preview = paint(planDoc(candidate, { verbosity: "normal" }));
    const receipt = paint(
      operationDoc(
        {
          ...candidate,
          mode: "apply",
          units: units.map((unit) => ({ ...unit, state: "committed" })),
        },
        { verbosity: "normal" },
      ),
    );
    for (const text of [preview, receipt]) {
      expect(text.match(/~\s+skills\/\w+/gu)?.map((row) => row.replace(/\s+/gu, " "))).toEqual([
        "~ skills/review",
        "~ skills/triage",
      ]);
      expect(text).toContain("1.1.0 -> 1.2.0");
      expect(text.match(/1\.1\.0/gu)).toHaveLength(2);
    }
    expect(preview).toContain("no changes made");
    expect(receipt).not.toContain("no changes made");
  });
  it.each(["preview", "apply"] as const)("separates intent from eligibility during %s", (mode) => {
    const candidate = review(
      steady,
      inline,
      { id: "rule:selected", label: "rules/selected", state: "ready", proposal: "updated" },
      { id: "skill:other", label: "skills/other", state: "ready", proposal: "skipped" },
      { id: "skill:unresolved", label: "skills/unresolved", state: "ready", proposal: "unknown" },
      {
        id: "skill:blocked",
        label: "skills/blocked",
        state: "blocked",
        proposal: "updated",
        message: "Resolve the conflict first",
      },
    );
    const text = paint(
      planDoc(
        {
          ...candidate,
          mode,
          riskConditions: [{ level: "confirmable", id: "replace", detail: "Confirm replacement" }],
        },
        { verbosity: "normal" },
      ),
    );
    expect(text).toContain(
      mode === "preview" ? "Would update 1 extension" : "Ready to update 1 extension",
    );
    expect(text).toMatch(/~\s+rules\/selected\s+update/u);
    expect(text).toContain("1 unchanged");
    // A unit the update does not apply to says so in the operation's verb, with
    // its producer's reason: on its own row where review lists every unit, and
    // counted and named beneath the ledger otherwise.
    if (mode === "apply") {
      expect(text).toMatch(/mcps\/inline\s+not updated\s+Set up directly in axm\.json/u);
    } else {
      expect(text).toContain(
        "1 extension not updated (mcps/inline): set up directly in axm.json, so there is no package to update",
      );
      expect(text).not.toMatch(/mcps\/inline\s+not updated/u);
    }
    expect(text).toMatch(/skills\/other\s+not selected/u);
    expect(text).toMatch(/skills\/unresolved\s+unknown/u);
    expect(text).toMatch(/skills\/blocked\s+blocked/u);
    expect(text).toContain("Resolve the conflict first");
    expect(text).not.toContain("pending");
  });

  it("agrees on a converged resolution without claiming installation or delivery", () => {
    const preview = paint(planDoc(review(steady), { verbosity: "normal" }));
    const receipt = paint(
      operationDoc(
        makeOperationResult({
          ...operation,
          mode: "apply",
          units: [{ ...steady, state: "unchanged" }],
        }),
        { verbosity: "normal" },
      ),
    );
    expect(preview).toContain("preview only");
    for (const text of [preview, receipt]) {
      expect(text).toContain("Nothing to update");
      expect(text).toContain("1 unchanged");
      expect(text).not.toMatch(/pending|would update|up to date|skills\/authored/iu);
    }
  });

  it.each(["failed", "blocked"] as const)("identifies %s work before approval", (state) => {
    const candidate = review({
      id: "skill:unavailable",
      label: "skills/unavailable",
      state,
      proposal: "updated",
      message: "Choose a compatible source",
    });
    const text = paint(planDoc(candidate, { verbosity: "normal" }));
    expect(text).toContain(`Update ${state}`);
    expect(text).toContain("skills/unavailable");
    expect(text).toContain("Choose a compatible source");
    expect(text).not.toContain("Would update");
  });

  it("keeps unknown work distinct from a confirmed no-op", () => {
    const candidate = review({
      id: "unresolved",
      label: "unresolved",
      state: "ready",
      proposal: "unknown",
    });
    const text = paint(planDoc(candidate, { verbosity: "normal" }));
    expect(text).toContain("Couldn't determine what would change");
    expect(text).toContain("unknown");
    expect(text).not.toMatch(/Would update|Nothing to update/u);
  });

  it("retains guidance for an inapplicable update through settlement", () => {
    const receipt = paint(
      operationDoc(
        makeOperationResult({
          ...operation,
          mode: "apply",
          units: [{ ...inline, state: "skipped" }],
        }),
        { verbosity: "normal" },
      ),
    );
    expect(receipt).toContain(
      "1 extension not updated (mcps/inline): set up directly in axm.json, so there is no package to update",
    );
    expect(receipt).not.toContain("not selected");
  });

  it("appends preview evidence once without a second verdict or ledger", () => {
    const candidate = review(steady);
    const terminal = operationDoc(candidate, {
      verbosity: "verbose",
      callouts: [paragraph({ text: "Selection evidence" })],
    });
    const text = paint([...planDoc(candidate, { verbosity: "verbose" }), ...terminal]);
    expect(text.match(/Selection evidence/gu)).toHaveLength(1);
    expect(text.match(/skills\/authored/gu)).toHaveLength(1);
    expect(text.match(/Nothing to update/gu)).toHaveLength(1);
  });
});
