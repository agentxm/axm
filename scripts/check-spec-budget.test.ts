import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { expect, it } from "vitest";
import { checkSpecificationBudget } from "./check-spec-budget-lib.js";
import { fixtureRun } from "./specification-verdict-fixtures.js";

it("charges each selected file including separately reported targets, and refuses missing timings", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "axm-spec-budget-"));
  try {
    const batches = new Map<string, { files: string[] }>();
    for (const [suite, target, source] of [
      ["cli-e2e", "e2e-main", "src/command.spec.ts"],
      ["cli-e2e-performance", "test:performance", "src/inventory.spec.ts"],
    ] as const) {
      const dir = path.join(root, "test-results", suite);
      fs.mkdirSync(dir, { recursive: true });
      const receipt = fixtureRun(
        { owner: "cli-e2e", source },
        { suite, task: { project: "cli-e2e", target } },
      );
      fs.writeFileSync(path.join(dir, "evidence.json"), JSON.stringify(receipt));
      fs.writeFileSync(
        path.join(dir, "junit.xml"),
        `<testsuites><testsuite name="${source}" time="181"/></testsuites>`,
      );
      batches.set("cli-e2e:" + target, { files: [source] });
    }
    const isolated = path.join(root, "test-results/cli-e2e-performance/junit.xml");
    expect(() => checkSpecificationBudget(root, batches)).toThrow("362.0s");
    fs.writeFileSync(
      isolated,
      '<testsuites><testsuite name="src/inventory.spec.ts" time="1"/></testsuites>',
    );
    expect(checkSpecificationBudget(root, batches)).toContain("182.0s");
    fs.writeFileSync(isolated, "<testsuites/>");
    expect(() => checkSpecificationBudget(root, batches)).toThrow("src/inventory.spec.ts");
    fs.unlinkSync(isolated);
    expect(() => checkSpecificationBudget(root, batches)).toThrow("cli-e2e-performance/junit.xml");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
