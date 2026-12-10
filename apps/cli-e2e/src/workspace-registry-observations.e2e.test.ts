import type * as http from "node:http";
import { expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import {
  makeEnvironmentProcessFixture,
  withEnvironmentRegistry,
} from "./test-support/environment-process-fixture.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "cli/archive/archives-at-the-observed-revision",
    "cli/deprecate/updates-guidance-at-the-observed-revision",
    "cli/yank/submits-the-requested-version-selection",
    "cli/settings-select-default-registry",
  ],
  boundary: "process",
  rationale:
    "The selected loopback Registry records the exact body, method and revision for each write. An unrelated configured origin receives no requests.",
});
const extension = "@acme/skills/managed";
const successor = "@acme/skills/successor";
const at = "2026-01-01T00:00:00.000Z";
const rawBody = (request: http.IncomingMessage) =>
  new Promise<unknown>((resolve, reject) => {
    const bytes: Buffer[] = [];
    request.on("data", (chunk: Buffer) => bytes.push(chunk));
    request.on("error", reject);
    request.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(bytes).toString("utf8")));
      } catch (e) {
        reject(e);
      }
    });
  });
const env = { AXM_TOKEN: "synthetic-management-token", AXM_TRACE: "0", AXM_TELEMETRY: "0" };
const flags = ["--non-interactive", "--quiet", "--json"];
it("applies lifecycle edits with the selected Registry revision and exact wire intent", async () => {
  const fixture = makeEnvironmentProcessFixture();
  const requests: Array<{
    path: string;
    method: string | undefined;
    revision: string | undefined;
    body: Promise<unknown>;
  }> = [];
  const available = { status: "available", fqn: successor };
  const cases = [
    {
      command: "archive",
      path: "archival",
      args: ["--clear-message"],
      before: { archivedAt: at, message: "prior" },
      after: { archivedAt: at },
      body: { message: null },
    },
    {
      command: "deprecate",
      path: "deprecation",
      args: ["--reason", "superseded", "--replacement", successor],
      before: null,
      after: { deprecatedAt: at, reason: "superseded", replacement: available },
      body: { reason: "superseded", message: null, replacement: { kind: "set", fqn: successor } },
    },
    {
      command: "deprecate",
      path: "deprecation",
      args: ["--reason", "unmaintained", "--clear-message", "--clear-replacement"],
      before: { deprecatedAt: at, reason: "superseded", message: "old", replacement: available },
      after: { deprecatedAt: at, reason: "unmaintained" },
      body: { reason: "unmaintained", message: null, replacement: { kind: "clear" } },
    },
  ] as const;
  try {
    await withEnvironmentRegistry(
      () => ({ status: 409, body: "{}" }),
      async (unselected, unexpected) => {
        for (const row of cases) {
          await withEnvironmentRegistry(
            (pathname, request) => {
              const read = request.method === "GET";
              requests.push({
                path: decodeURIComponent(pathname),
                method: request.method,
                revision: request.headers["if-match"],
                body: read ? Promise.resolve(null) : rawBody(request),
              });
              return {
                body: JSON.stringify(
                  read
                    ? { [row.path]: row.before, revision: "observed-v7" }
                    : {
                        target: extension,
                        before: row.before,
                        after: row.after,
                        disposition: row.before === null ? "created" : "edited",
                        revision: "written-v8",
                      },
                ),
              };
            },
            async (origin) => {
              fixture.writeProjectSettings({
                defaultRegistry: "unused",
                sources: [
                  { name: "unused", type: "registry", location: unselected },
                  { name: "selected", type: "registry", location: origin },
                ],
              });
              const result = await fixture.run(
                [row.command, extension, "--registry", "selected", ...row.args, ...flags],
                env,
              );
              expect(result.exitCode, result.stdout + result.stderr).toBe(0);
              expect(JSON.parse(result.stdout)).toMatchObject({
                ok: true,
                result: { revision: "written-v8" },
              });
              expect(requests.map((r) => [r.method, r.path, r.revision])).toEqual([
                ["GET", "/v1/extensions/" + extension + "/" + row.path, undefined],
                ["PUT", "/v1/extensions/" + extension + "/" + row.path, "observed-v7"],
              ]);
              expect(await requests[1]?.body).toEqual(row.body);
              requests.length = 0;
            },
          );
        }
        expect(unexpected).toEqual([]);
      },
    );
  } finally {
    fixture.cleanup();
  }
}, 90_000);

it("yanks the acknowledged available versions in one collection request to the explicitly selected origin", async () => {
  const fixture = makeEnvironmentProcessFixture();
  const seen: Array<Promise<unknown>> = [];
  try {
    await withEnvironmentRegistry(
      (_path, request) => {
        seen.push(rawBody(request));
        return {
          body: JSON.stringify({
            selection: "all-available",
            affectedVersions: ["1.0.0", "2.0.0"],
            futureVersionsAffected: false,
            before: ["1.0.0", "2.0.0"],
            after: [],
            disposition: "changed",
            revision: "retired-v2",
          }),
        };
      },
      async (origin, paths, requests) => {
        const result = await fixture.run(
          ["yank", extension, "--registry", origin, "--all-versions", ...flags],
          env,
        );
        expect(result.exitCode, result.stdout + result.stderr).toBe(0);
        expect(paths.map((p) => decodeURIComponent(p))).toEqual([
          "/v1/extensions/" + extension + "/versions/yank",
        ]);
        expect(requests[0]?.method).toBe("POST");
        expect(await Promise.all(seen)).toEqual([{ selection: "all-available" }]);
        expect(JSON.parse(result.stdout)).toMatchObject({
          ok: true,
          result: { revision: "retired-v2", affectedVersions: ["1.0.0", "2.0.0"] },
        });
      },
    );
  } finally {
    fixture.cleanup();
  }
}, 60_000);
