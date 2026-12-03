import { describe, expect, it } from "vitest";
import {
  fixtureContext,
  fixtureInputs,
  fixtureRun,
  fixtureSource,
} from "./specification-verdict-fixtures.js";
import type { CatalogExecutionBinding } from "./specification-catalog-lib.js";
import {
  assessExecutionEvidence,
  computeVerdict,
  renderVerdictMarkdown,
} from "./specification-verdict-lib.js";

const assess = (context = fixtureContext(), source = fixtureSource()) =>
  assessExecutionEvidence(
    source.specification.source,
    source.contentDigest,
    "memory",
    "per-change",
    context,
  );

describe("native execution receipt validation", () => {
  it("does not hide a later failure behind an earlier passing execution", () => {
    const result = assess(
      fixtureContext({
        runs: [
          fixtureRun(),
          fixtureRun({ passed: 2, failed: 1 }, { finishedAt: "2026-09-05T11:00:00Z" }),
        ],
      }),
    );
    expect(result).toMatchObject({ status: "fresh", outcome: "failed" });
  });

  it.each([{ complete: false }, { inputsStable: false }])(
    "does not present an interrupted or unstable run as fresh success: %j",
    (run) => {
      expect(assess(fixtureContext({ runs: [fixtureRun({}, run)] })).status).not.toBe("fresh");
    },
  );

  it("treats a pending execution as partial, never a pass", () => {
    expect(assess(fixtureContext({ runs: [fixtureRun({ pending: 1, passed: 2 })] })).status).toBe(
      "partial",
    );
  });

  it("invalidates evidence recorded against a rebuilt runtime", () => {
    expect(
      assess(fixtureContext({ inputs: { ...fixtureInputs, runtimeDigest: "new-build" } })).status,
    ).toBe("stale");
  });

  it("rejects a specification receipt whose file ran as an ordinary test", () => {
    expect(assess(fixtureContext({ runs: [fixtureRun({ purpose: "test" })] }))).toMatchObject({
      status: "missing",
      outcome: "not-run",
    });
  });
});

/**
 * Supersedes the retired specification identity
 * `system/process/evidence-reports-match-executed-inputs`
 * (see `specifications/disposition-ledger.json`): the report attributes an
 * execution only to the requirement whose declared entrypoint actually ran,
 * with the inputs that run observed.
 */
describe("execution evidence attribution", () => {
  const report = (context = fixtureContext(), source = fixtureSource()) =>
    computeVerdict([], [source], context).affected[0]?.evidence ?? [];

  it("reports a current complete run with its actual outcome and input provenance", () => {
    expect(report()[0]).toMatchObject({
      status: "fresh",
      outcome: "passed",
      boundary: "memory",
      selection: "per-change",
      detail: expect.stringContaining("recorded-revision"),
    });
  });

  it("rejects an unchanged path whose specification contents differ", () => {
    expect(report(fixtureContext(), fixtureSource("new assertion"))[0]?.status).toBe("stale");
  });

  it("does not transfer a passing source result to unexecuted boundaries or human assessments", () => {
    const source = fixtureSource(undefined, {
      methods: ["example", "review"],
      selection: "platform-matrix",
    });
    const boundSource = {
      ...source,
      specification: {
        ...source.specification,
        boundEvidence: [{ gate: "axm:static-check", verifies: "Checks a repository constraint." }],
      },
    };
    expect(
      report(
        fixtureContext({
          executionBindings: [
            {
              source: "apps/cli-e2e/src/install.e2e.test.ts",
              requirements: [source.specification.metadata.requirement],
              boundary: "process",
              rationale: "Observes real process output.",
            },
          ],
        }),
        boundSource,
      ),
    ).toEqual([
      expect.objectContaining({ status: "fresh", outcome: "passed", selection: "platform-matrix" }),
      expect.objectContaining({ status: "unverified", boundary: "human assessment" }),
      expect.objectContaining({ status: "missing", boundary: "process" }),
      expect.objectContaining({ status: "missing", boundary: "static gate" }),
    ]);
  });

  it("attributes imported scenarios only through their selected execution entrypoint", () => {
    const source = fixtureSource();
    const helper = "apps/cli-e2e/src/cli-commands/auth/token/token.e2e.ts";
    const entrypoint = "apps/cli-e2e/src/auth.e2e.test.ts";
    const binding = (executionSource: string): CatalogExecutionBinding => ({
      source: executionSource,
      requirements: [source.specification.metadata.requirement],
      boundary: "process",
      rationale: "Executes the imported token scenarios through the selected Vitest entrypoint.",
    });
    const run = (file: Record<string, unknown> = {}) =>
      fixtureRun(
        { source: entrypoint, contentDigest: "entrypoint-digest", ...file },
        { suite: "cli-e2e", selection: [entrypoint] },
      );
    const base = {
      runs: [fixtureRun(), run()],
      sourceDigests: new Map([
        [helper, "helper-digest"],
        [entrypoint, "entrypoint-digest"],
      ]),
    };
    const assessBinding = (sourcePath: string, overrides = {}) =>
      report(
        fixtureContext({ ...base, executionBindings: [binding(sourcePath)], ...overrides }),
      )[1];

    expect({
      importedOnly: assessBinding(helper),
      executedEntrypoint: assessBinding(entrypoint),
      changedImportedInput: assessBinding(entrypoint, {
        inputs: { ...fixtureInputs, sourceDigest: "changed-imported-source" },
      }),
      filteredEntrypoint: assessBinding(entrypoint, {
        runs: [fixtureRun(), run({ filtered: true })],
      }),
      skippedEntrypoint: assessBinding(entrypoint, {
        runs: [fixtureRun(), run({ passed: 2, skipped: 1 })],
      }),
    }).toMatchObject({
      importedOnly: { status: "missing", outcome: "not-run" },
      executedEntrypoint: { status: "fresh", outcome: "passed" },
      changedImportedInput: { status: "stale" },
      filteredEntrypoint: { status: "partial" },
      skippedEntrypoint: { status: "partial", outcome: "skipped" },
    });
  });
});

describe("requirement change classification", () => {
  const base = fixtureSource();
  const change = (head = base, context = fixtureContext()) =>
    computeVerdict([base], [head], context).affected[0]?.change;

  it("classifies metadata and bound-evidence changes as contract revisions", () => {
    expect(change(fixtureSource(undefined, { statement: "AXM shall install dependencies." }))).toBe(
      "revised-contract",
    );
    const bound = fixtureSource();
    expect(
      change({
        ...bound,
        specification: {
          ...bound.specification,
          boundEvidence: [{ gate: "lint: gate", verifies: "Rejects the violation." }],
        },
      }),
    ).toBe("revised-contract");
  });

  it("classifies a changed decisive example surface as a possible rule revision", () => {
    expect(
      change(
        fixtureSource(
          'describe("Install", () => { it("installs the selected extension and its dependencies", () => {}); });',
        ),
      ),
    ).toBe("possibly-revised-rule");
  });

  it("classifies a body-only change as revised evidence and formatting as no change", () => {
    expect(
      change(
        fixtureSource(
          'describe("Install", () => { const helper = 1; it("installs the selected extension", () => { expect(helper).toBe(1); }); });',
        ),
      ),
    ).toBe("revised-evidence");
    expect(
      change(
        fixtureSource(
          '// reformatted\ndescribe("Install", () => {\n  it("installs the selected extension", () => {});\n});\n',
        ),
      ),
    ).toBeUndefined();
  });

  it("classifies an unchanged file at a new path as moved, with identity preserved", () => {
    const moved = fixtureSource(
      undefined,
      {},
      {
        owner: "extension-lifecycle",
        source:
          "packages/core/workspace-features/src/lifecycle/lifecycle/installs-selected-extension.spec.ts",
      },
    );
    const verdict = computeVerdict([base], [moved], fixtureContext());
    expect(verdict.affected).toEqual([
      expect.objectContaining({
        requirement: "cli/install/installs-selected-extension",
        change: "moved",
        movedFrom: `extension-lifecycle: ${base.specification.source}`,
        movedTo: `extension-lifecycle: ${moved.specification.source}`,
      }),
    ]);
  });

  it("classifies a moved file with a changed body as revised evidence, not a move", () => {
    const moved = fixtureSource(
      'describe("Install", () => { const x = 1; it("installs the selected extension", () => {}); });',
      {},
      { source: "packages/core/workspace-features/src/lifecycle/other/installs.spec.ts" },
    );
    expect(change(moved)).toBe("revised-evidence");
  });

  it("reports implementation impact only for otherwise unchanged requirements", () => {
    const context = fixtureContext({ implementationChanges: ["apps/cli/src/install.ts"] });
    expect(change(base, context)).toBe("implementation-impact");
  });
});

describe("verdict presentation", () => {
  it("distinguishes contract changes from evidence maintenance", () => {
    const base = fixtureSource();
    const contract = renderVerdictMarkdown(
      computeVerdict(
        [base],
        [fixtureSource(undefined, { statement: "AXM shall install dependencies." })],
        fixtureContext(),
      ),
    );
    expect(contract).toContain("Merging accepts these contract changes.");
    const evidence = renderVerdictMarkdown(
      computeVerdict(
        [base],
        [
          fixtureSource(
            'describe("Install", () => { const x = 1; it("installs the selected extension", () => {}); });',
          ),
        ],
        fixtureContext(),
      ),
    );
    expect(evidence).not.toContain("Merging accepts");
  });

  it("renders removals without inventing execution evidence, explained by the ledger or supersession", () => {
    const base = fixtureSource();
    const unexplained = computeVerdict([base], [], fixtureContext());
    expect(unexplained.affected).toEqual([
      expect.objectContaining({ change: "removed", evidence: [] }),
    ]);
    expect(renderVerdictMarkdown(unexplained)).toContain(
      "| Removed requirement — unexplained removal |",
    );
    const ledger = renderVerdictMarkdown(
      computeVerdict(
        [base],
        [],
        fixtureContext({
          dispositions: [
            {
              requirement: base.specification.metadata.requirement,
              disposition: "converted-to-test",
              basis: "Implementation detail with no external standing.",
            },
          ],
        }),
      ),
    );
    expect(ledger).toContain(
      "| Removed requirement — converted to an ordinary test: Implementation detail with no external standing. |",
    );
    const successor = fixtureSource(undefined, {
      requirement: "cli/install/installs-selection",
      title: "Install realizes the selection",
      supersedes: [base.specification.metadata.requirement],
    });
    const superseded = renderVerdictMarkdown(computeVerdict([base], [successor], fixtureContext()));
    expect(superseded).toContain(
      "| Removed requirement — superseded by `cli/install/installs-selection`: The successor declares this identity in `supersedes`. |",
    );
  });
});
