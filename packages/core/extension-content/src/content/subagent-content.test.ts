import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import { describe, expect, it, layer } from "@effect/vitest";
import { loadSubagentPackage, nativeSubagentFormat, parseNativeSubagent } from "../index.js";

it("selects the agent's native syntax without guessing for unsupported agents", () => {
  expect(nativeSubagentFormat("claude-code")).toBe("markdown");
  expect(nativeSubagentFormat("codex")).toBe("toml");
  expect(nativeSubagentFormat("kiro-cli")).toBe("json");
  expect(nativeSubagentFormat("unknown-agent")).toBeUndefined();
  expect(nativeSubagentFormat("toString")).toBeUndefined();
});

layer(NodeServices.layer, { excludeTestServices: true })(
  "contained subagent package loading",
  (it) => {
    const native = "---\nname: reviewer\ndescription: Reviews\n---\nReview natively.";
    const nativeContent = (pkg: Effect.Success<ReturnType<typeof loadSubagentPackage>>) =>
      ["claude-code", "cursor"].map((agentId) => {
        const implementation = pkg.implementations[agentId];
        return implementation?.kind === "native" ? implementation.native.content : undefined;
      });

    it.effect(
      "rechecks source containment, current text and strict schema when a manifest parse is supplied",
      () =>
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const path = yield* Path.Path;
          const root = yield* fs.makeTempDirectoryScoped();
          const manifest = path.join(root, "subagent.json");
          const raw = {
            owner: "@acme",
            type: "subagent",
            name: "review",
            description: "Review guidance",
            version: "1.0.0",
            core: { instructions: "guide.md" },
          };
          const text = JSON.stringify(raw);
          yield* fs.writeFileString(manifest, text);
          yield* fs.writeFileString(path.join(root, "guide.md"), "Original guidance.");
          const prepared = { path: manifest, text, raw };
          const first = yield* loadSubagentPackage(root, prepared);
          expect(first.core?.instructions).toBe("Original guidance.");
          const invalid = JSON.stringify({ ...raw, extra: "unsupported" });
          yield* fs.writeFileString(manifest, invalid);
          const stale = yield* loadSubagentPackage(root, prepared).pipe(Effect.flip);
          expect(stale.reason).toBe("manifest-invalid");
          const wrongPath = yield* loadSubagentPackage(root, {
            ...prepared,
            path: path.join(root, "other.json"),
            text: invalid,
          }).pipe(Effect.flip);
          expect(wrongPath.reason).toBe("manifest-invalid");
          const extra = yield* loadSubagentPackage(root, {
            path: manifest,
            text: invalid,
            raw: { ...raw, extra: "unsupported" },
          }).pipe(Effect.flip);
          expect(extra.reason).toBe("manifest-invalid");
          const outside = yield* fs.makeTempDirectoryScoped();
          const external = path.join(outside, "manifest.json");
          yield* fs.writeFileString(external, text);
          yield* fs.remove(manifest);
          yield* fs.symlink(external, manifest);
          const escaped = yield* loadSubagentPackage(root, prepared).pipe(Effect.flip);
          expect(escaped).toMatchObject({ reason: "reference-invalid", source: "subagent.json" });
        }).pipe(Effect.scoped),
    );

    it.effect("checks a shared source's containment again in a later load", () =>
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const outside = yield* fs.makeTempDirectoryScoped();
        yield* fs.writeFileString(path.join(outside, "external.md"), native);
        const root = yield* fs.makeTempDirectoryScoped();
        yield* fs.writeFileString(
          path.join(root, "subagent.json"),
          JSON.stringify({
            owner: "@acme",
            type: "subagent",
            name: "review",
            version: "1.0.0",
            description: "Reviews",
            implementations: {
              "claude-code": { kind: "native", source: "agents/reviewer.md" },
              cursor: { kind: "native", source: "agents/reviewer.md" },
            },
          }),
        );
        const sourcePath = path.join(root, "agents", "reviewer.md");
        yield* fs.makeDirectory(path.dirname(sourcePath), { recursive: true });
        yield* fs.writeFileString(sourcePath, native);
        const load = loadSubagentPackage(root);
        expect(nativeContent(yield* load)).toEqual([native, native]);
        yield* fs.remove(sourcePath);
        yield* fs.symlink(path.join(outside, "external.md"), sourcePath);
        const error = yield* Effect.flip(load);
        expect({ reason: error.reason, source: error.source, detail: error.detail }).toEqual({
          reason: "reference-invalid",
          source: "agents/reviewer.md",
          detail: 'Source "agents/reviewer.md" escapes its package.',
        });
      }).pipe(Effect.scoped),
    );
  },
);

describe("native subagent parsing", () => {
  it.effect("uses OpenCode and Mistral filename identity without rewriting native fields", () =>
    Effect.gen(function* () {
      const opencode = yield* parseNativeSubagent({
        agentId: "opencode",
        source: "native/file-identity.md",
        content: "---\nname: retained-config\ndescription: Reviews\n---\nReview.",
      });
      expect(opencode.name).toBe("file-identity");
      expect(opencode.configuration["name"]).toBe("retained-config");
      const mistral = yield* parseNativeSubagent({
        agentId: "mistral-vibe",
        source: "native/vibe-review.toml",
        content:
          'agent_type = "subagent"\ndisplay_name = "Reviewer"\nsystem_prompt_id = "existing-user-prompt"\n',
      });
      expect(mistral.name).toBe("vibe-review");
      expect(mistral.instructions).toBe("");
      expect(mistral.configuration["system_prompt_id"]).toBe("existing-user-prompt");
    }),
  );

  it.effect.each([
    {
      agentId: "cursor",
      label: "a path as the name",
      source: "native/a.md",
      content: "---\nname: ../../escape\n---\nBody",
      diagnostic: "safe native name",
    },
    {
      agentId: "kiro-cli",
      label: "an unsafe nested key",
      source: "native/a.json",
      content: '{"name":"review", "nested":{"__proto__":{}}}',
      diagnostic: "unsafe",
    },
    {
      agentId: "codex",
      label: "Markdown instead of TOML",
      source: "native/review.md",
      content: "---\nname: review\ndescription: Reviews\n---\nReview.",
      diagnostic: "toml",
    },
    {
      agentId: "codex",
      label: "missing instructions",
      source: "native/review.toml",
      content: 'name = "review"\ndescription = "Reviews"',
      diagnostic: "developer_instructions",
    },
    {
      agentId: "claude-code",
      label: "a missing description",
      source: "native/review.md",
      content: "---\nname: review\n---\nReview.",
      diagnostic: "description",
    },
    {
      agentId: "mistral-vibe",
      label: "a top-level agent",
      source: "native/review.toml",
      content: 'agent_type = "agent"',
      diagnostic: "agent_type",
    },
  ])("rejects $agentId definitions with $label", ({ agentId, source, content, diagnostic }) =>
    Effect.gen(function* () {
      const error = yield* parseNativeSubagent({ agentId, source, content }).pipe(Effect.flip);
      expect(error).toMatchObject({ reason: "native-invalid", source });
      expect(error.detail).toContain(diagnostic);
    }),
  );
});
