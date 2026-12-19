import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { afterEach } from "vitest";
import { defineSpecification } from "@agentxm/specification-metadata";
import { directoryFlag } from "../../cli-flags/index.js";
import { makeSpecWorkspace } from "../../test-support/install-harness.js";
import { handleInstall } from "../install/handler.js";
import { handleUpdate } from "./handler.js";

export const specification = defineSpecification({
  requirement: "cli/update/legacy-index-preview-is-conditional",
  title: "Verbose updates can suggest a scoped preview of a modern skill index",
  statement:
    "Only after update successfully checks a directly installed, unaliased skill at an unambiguous public legacy index shall verbose human output show the file count and suggest a conditional skills install preview of that entry at the same origin's standard modern index, preserving the workspace scope, explicit directory, ordinary update action and machine output without probing or selecting the alternative.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "safe-repetition"],
  boundary: "platform",
  boundaryRationale:
    "The real install and update handlers and human and machine renderers operate in isolated native workspaces over an observed HTTP transport.",
  methods: ["decision-table", "example"],
  derivedFrom: ["cli/install/source-switches-are-previewed-and-atomic"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("optional modern skill discovery", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  it.effect.each([
    { mode: "verbose", scope: "project" },
    { mode: "verbose", scope: "user" },
    { mode: "normal", scope: "project" },
    { mode: "quiet", scope: "project" },
    { mode: "machine", scope: "project" },
    { mode: "private", scope: "project" },
  ] as const)("limits the preview to verbose human checks ($mode, $scope)", ({ mode, scope }) =>
    Effect.gen(function* () {
      const base = "https://skills.example.test/.well-known/skills/";
      const index = base + "index.json";
      const listing = JSON.stringify({
        skills: [{ name: "review", files: ["SKILL.md", "guide.md"] }],
      });
      const replies = new Map([
        [index, listing],
        [base + "review/SKILL.md", "---\nname: review\n---\nRead guide.md.\n"],
        [base + "review/guide.md", "Check changes.\n"],
      ]);
      const requests: Array<string> = [];
      const workspace = makeSpecWorkspace({
        scope,
        settings: { agents: ["claude-code"] },
        userSettings: { agents: ["claude-code"] },
        flags: { verbose: mode !== "normal", quiet: mode === "quiet", json: mode === "machine" },
        screen: { kind: mode === "machine" ? "machine" : "human", columns: 200 },
        httpClient: HttpClient.make((request) =>
          Effect.sync(() => {
            const url = Option.getOrThrow(HttpClientRequest.toUrl(request)).href;
            requests.push(url);
            const body = replies.get(url);
            if (body === undefined) throw new Error("Unexpected request");
            return HttpClientResponse.fromWeb(request, new Response(body));
          }),
        ),
      });
      cleanups.push(workspace.cleanup);
      yield* workspace.provide(
        handleInstall({
          type: Option.some("skill"),
          source: Option.some(index + "#skill=review"),
          selectors: { skill: ["review"] },
          all: false,
          preview: false,
          bind: [],
          bindEnv: [],
          localName: Option.none(),
          bundled: false,
        }),
      );
      if (mode === "private") {
        const privateIndex = index + "?token=private";
        workspace.writeSettings({
          ...workspace.readSettingsRecord(),
          skills: { review: privateIndex + "#skill=review" },
        });
        replies.set(privateIndex, listing);
        replies.delete(index);
      }
      requests.length = 0;
      workspace.streams?.log.splice(0);
      // A changed supporting file still has an ordinary update to apply.
      if (scope === "user") replies.set(base + "review/guide.md", "Check changes and tests.\n");
      const before = workspace.snapshotContent(".");
      yield* workspace.provide(
        handleUpdate({ source: Option.none(), reinstall: false, preview: true }).pipe(
          Effect.provideService(directoryFlag, Option.some("../review space")),
        ),
      );
      if (mode === "private") expect(requests.join(" ")).not.toContain("agent-skills");
      else expect(requests.sort()).toEqual([...replies.keys()].sort());
      expect(workspace.snapshotContent(".")).toEqual(before);
      const notes = workspace.streams?.lines("stderr").join("\n") ?? "";
      const result = workspace.streams?.lines("stdout").join("\n") ?? "";
      expect(result).not.toContain("agent-skills");
      if (mode !== "verbose") {
        expect(notes).not.toContain("agent-skills");
        expect(notes).not.toContain("?token=private");
        return;
      }
      if (scope === "user") expect(result).toContain("Apply these changes");
      expect(notes).toContain("Checked 2 files for skills/review");
      expect(notes).toContain("If the publisher offers");
      expect(notes).toContain("axm skills install --skill review --preview");
      expect(notes).toContain("--directory '../review space'");
      expect(notes.includes("--scope user")).toBe(scope === "user");
      expect(notes).toContain(
        "'https://skills.example.test/.well-known/agent-skills/index.json#skill=review'",
      );
    }),
  );
});
