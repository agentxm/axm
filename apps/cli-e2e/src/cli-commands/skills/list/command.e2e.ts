/**
 * E2E tests for the `axm skills list` inventory command.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli } from "../../../utils.js";

// Process evidence for this module is bound by the skills.e2e.test.ts Vitest entrypoint.

describe("axm skills list", () => {
  it("inventories unmanaged user skills without settings or a lockfile", async () => {
    const userHome = createTempDir("axm-skills-list-user-home-");
    const emptyHome = createTempDir("axm-skills-list-empty-home-");
    try {
      const skillDir = path.join(userHome.path, ".agents", "skills", "native-only");
      fs.mkdirSync(skillDir, { recursive: true });
      fs.writeFileSync(path.join(skillDir, "SKILL.md"), "# Native only\n");

      const result = await runCli(["skills", "list", "--scope", "user", "--json"], {
        cwd: userHome.path,
        env: {
          AXM_USER_HOME: userHome.path,
          HOME: emptyHome.path,
        },
      });

      expect(result.exitCode).toBe(0);
      expect(JSON.parse(result.stdout)).toMatchObject({
        ok: true,
        result: {
          count: 1,
          items: [
            {
              name: "native-only",
              management: "unmanaged",
              installed: true,
              scope: "user",
            },
          ],
        },
      });
    } finally {
      userHome.cleanup();
      emptyHome.cleanup();
    }
  });

  it("rejects a malformed authoritative lockfile", async () => {
    const temp = createTempDir();
    try {
      fs.mkdirSync(path.join(temp.path, ".axm"), { recursive: true });
      fs.writeFileSync(
        path.join(temp.path, "axm.json"),
        `${JSON.stringify({ agents: [] }, null, 2)}\n`,
      );
      fs.writeFileSync(path.join(temp.path, "axm.lock"), 'version = "invalid"\n');

      const result = await runCli(["skills", "list", "--json"], { cwd: temp.path });

      expect(result.exitCode).toBe(9);
    } finally {
      temp.cleanup();
    }
  });
});
