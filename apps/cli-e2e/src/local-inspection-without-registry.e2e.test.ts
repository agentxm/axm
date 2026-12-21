import { expect, it } from "vitest";
import { createBinaryRunner } from "@agentxm/e2e-utils";

import { resolveHostBinaryPath } from "@agentxm/test-support/distribution-targets";
import {
  makeEnvironmentProcessFixture,
  withEnvironmentRegistry,
} from "./test-support/environment-process-fixture.js";
import { writeLocalSkillPackage } from "./test-support/spec-file-store.js";

it("local inspection succeeds without contacting an unavailable configured Registry", async () => {
  const fixture = makeEnvironmentProcessFixture(createBinaryRunner(resolveHostBinaryPath()));
  const environment = { AXM_TOKEN: "e2e-test-token", AXM_TELEMETRY: "0", AXM_TRACE: "0" };
  try {
    await withEnvironmentRegistry(
      () => ({
        status: 503,
        body: JSON.stringify({
          type: "https://registry.agentxm.ai/v1/problems/unavailable",
          title: "Unavailable",
          status: 503,
          detail: "Controlled Registry outage",
          code: "unavailable",
        }),
      }),
      async (origin, requests) => {
        fixture.writeProjectSettings({
          owner: "@acme",
          agents: ["claude-code"],
          sources: [{ name: "test", type: "registry", location: origin }],
          defaultRegistry: "test",
          skills: {},
        });
        const source = writeLocalSkillPackage(fixture.root, { name: "local-review" });
        const installed = await fixture.run(
          ["install", source, "--skill", "local-review", "--json"],
          environment,
        );
        expect(installed.exitCode, installed.stdout + installed.stderr).toBe(0);
        expect(requests).toEqual([]);
        for (const command of ["list", "lint"]) {
          const result = await fixture.run([command, "--json"], environment);
          expect(result.exitCode, `${command}\n${result.stdout}\n${result.stderr}`).toBe(0);
          expect(() => JSON.parse(result.stdout)).not.toThrow();
          if (command === "list") expect(result.stdout).toContain("local-review");
          expect(requests).toEqual([]);
        }
        const remote = await fixture.run(
          ["view", "@acme/skills/remote", "--registry", origin, "--json"],
          environment,
        );
        expect(remote.exitCode).not.toBe(0);
        expect(requests.length).toBeGreaterThan(0);
      },
    );
  } finally {
    fixture.cleanup();
  }
});
