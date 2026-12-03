import * as fs from "node:fs";
import * as path from "node:path";
import { zipSync } from "fflate";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { parseNativeSubagent } from "@agentxm/extension-content";
import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import {
  applyInstallAcceptingExecutionChanges,
  installRequest,
} from "../../testing/install-world.js";
import { makeLifecycleFixture } from "../testing.js";

describe("HTTP Subagent resources", () => {
  it.effect(
    "binds an HTTP Subagent's resources to its retained package",
    () =>
      Effect.gen(function* () {
        const url = "https://packages.example.test/reviewers.zip";
        const instructions = "Review the complete change against the project conventions.\n";
        const encode = (value: string) => new TextEncoder().encode(value);
        const archive = zipSync({
          "collection/reviewer/subagent.json": encode(
            JSON.stringify({
              owner: "@acme",
              type: "subagent",
              name: "reviewer",
              version: "1.0.0",
              implementations: {
                codex: { kind: "native", source: "native/reviewer.toml" },
                opencode: { kind: "native", source: "native/reviewer.md" },
              },
            }),
          ),
          "collection/reviewer/native/reviewer.toml": encode(
            'name = "investigator"\ndescription = "Review"\ndeveloper_instructions = "Review."\nmodel_instructions_file = "../prompts/review.md"\n',
          ),
          "collection/reviewer/native/reviewer.md": encode(
            '---\ndescription: Review\nprompt: "{file:../prompts/review.md}"\n---\n',
          ),
          "collection/reviewer/prompts/review.md": encode(instructions),
        });
        const client = HttpClient.make((request) =>
          Effect.sync(() =>
            HttpClientResponse.fromWeb(
              request,
              request.url === url ? new Response(archive) : new Response(null, { status: 404 }),
            ),
          ),
        );
        const workspace = yield* Effect.acquireRelease(
          Effect.sync(() =>
            makeLifecycleFixture({
              sources: "live",
              settings: { agents: ["codex", "opencode"] },
              httpClient: Layer.succeed(HttpClient.HttpClient, client),
            }),
          ),
          (workspace) => Effect.sync(workspace.cleanup),
        );
        const installed = yield* workspace
          .provide(
            applyInstallAcceptingExecutionChanges(
              installRequest({
                type: "subagent",
                subject: { kind: "source", source: url },
                names: ["reviewer"],
              }),
            ),
          )
          .pipe(Effect.scoped);
        expect(deriveOperationOutcome(installed), JSON.stringify(installed)).toBe("applied");

        // After the acquisition scope closes, each agent's reference resolves
        // into the retained package rather than the released extraction.
        const definition = yield* parseNativeSubagent({
          agentId: "codex",
          source: "investigator.toml",
          content: workspace.readFile(".codex/agents/investigator.toml"),
        });
        const reference = definition.configuration["model_instructions_file"];
        if (typeof reference !== "string") throw new Error("Expected a bound instruction file");
        expect(path.relative(workspace.workspaceRoot, reference).split(path.sep)[0]).toBe(
          "agent_extensions",
        );
        expect(fs.readFileSync(reference, "utf8")).toBe(instructions);
        const opencode = workspace.readFile(".opencode/agents/reviewer.md");
        expect(opencode).toContain(`---\n${instructions.trim()}`);
        expect(opencode).not.toContain("{file:");
      }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
    90_000,
  );
});
