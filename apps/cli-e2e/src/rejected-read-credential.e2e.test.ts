/**
 * Process evidence for `cli/reads-carry-the-invocations-credential`.
 *
 * The specification lives beside the auth middleware in
 * `packages/supporting/registry-access/src/adapters/`. These rows keep what it
 * cannot observe: a real invocation reading from a Registry that answers a
 * stored session it cannot resolve with 401, renewing over real HTTP and retrying.
 */

import * as fs from "node:fs";
import * as path from "node:path";

import { describe, expect, it } from "vitest";

import { defineExecutionBinding } from "@agentxm/specification-metadata";

import { startHttpRegistry } from "@agentxm/client-e2e-utils/http-registry";
import { createTempDir } from "@agentxm/client-e2e-utils";
import { runCli, writeUserDefaultRegistry } from "./utils.js";

export const executionBinding = defineExecutionBinding({
  requirements: ["cli/reads-carry-the-invocations-credential"],
  boundary: "process",
  rationale:
    "Only a real invocation against a real HTTP origin shows a rejected read travelling the same renewal as a rejected write.",
});

const READ = ["view", "@test/skills/absent", "--json"] as const;
// Metadata selection is a repeat-safe POST. Keep the complete request log in
// assertion diagnostics, including the separate credential-renewal exchange.
const READ_PATH = "/v1/resolutions";

describe("A read the Registry rejects for its credential", () => {
  it("renews the stored session once and retries the read", async () => {
    const registry = await startHttpRegistry({
      rotatingSession: {
        accessToken: "axm_ses_current",
        refreshToken: "axm_ref_stored",
        grantDelayMs: 0,
      },
    });
    const home = createTempDir();
    try {
      // The stored access token is one the Registry no longer resolves, and it
      // has not lapsed, so nothing renews it before the read is rejected.
      const directory = path.join(home.path, ".config", "axm");
      fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
      fs.writeFileSync(
        path.join(directory, "credentials.json"),
        JSON.stringify({
          version: 1,
          registries: {
            [registry.url]: {
              accounts: {
                "@test": {
                  access_token: "axm_ses_unresolvable",
                  refresh_token: "axm_ref_stored",
                  expires_at: "2099-01-01T00:00:00.000Z",
                  active: true,
                },
              },
            },
          },
        }),
        { mode: 0o600 },
      );
      writeUserDefaultRegistry(home.path, registry.url);

      const result = await runCli(READ, {
        env: {
          HOME: home.path,
          AXM_USER_HOME: home.path,
          AXM_TOKEN: "",
          AXM_TOKEN_FILE: "",
          SSH_TTY: "/dev/ttys000",
        },
      });

      // The retried read is answered on its merits: the extension is absent,
      // and a signed-in reader is not told to sign in.
      expect(JSON.parse(result.stdout), result.stdout + result.stderr).toMatchObject({
        ok: false,
        code: "not_found",
      });
      expect(result.stdout).not.toContain("axm login");
      expect(registry.presentedRefreshTokens).toEqual(["axm_ref_stored"]);
      const reads = registry.requests.filter((request) => request.path === READ_PATH);
      expect(
        reads.map((request) => [request.method, request.authorization, request.status]),
        JSON.stringify(registry.requests),
      ).toEqual([
        ["POST", "Bearer axm_ses_unresolvable", 401],
        ["POST", "Bearer axm_ses_current-r1", 200],
        // The phase discards a response spanning credential renewal and reads
        // with the new authority generation. Absence is a per-item outcome.
        ["POST", "Bearer axm_ses_current-r1", 200],
      ]);
    } finally {
      home.cleanup();
      await registry.close();
    }
  });
});
