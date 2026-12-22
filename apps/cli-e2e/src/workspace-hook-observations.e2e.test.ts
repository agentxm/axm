import * as fs from "node:fs";
import * as path from "node:path";
import { expect, it } from "vitest";
import { defineExecutionBinding } from "@agentxm/specification-metadata";
import { snapshotTree } from "@agentxm/test-support";
import { makeDirectoryFixture } from "./test-support/directory-harness.js";
import { writeWorkspaceState } from "./test-support/protected-state.js";

export const executionBinding = defineExecutionBinding({
  requirements: [
    "extensions/hooks/resolve-typed-consumer-configuration",
    "cli/hooks/test/executes-declared-fixtures",
    "cli/hooks/configure/preserves-acquisition-and-package-content",
    "cli/show/bounds-path-ownership",
    "cli/check/selection-is-explicit",
  ],
  boundary: "process",
  rationale:
    "The installed CLI selects and executes one named fixture with consumer values, preserves the authored body during configuration, and resolves its exact package path in show and check.",
});

it("selects Hook fixture, configuration and owned path through the installed commands", async () => {
  const fixture = makeDirectoryFixture();
  try {
    const root = fixture.invoking;
    writeWorkspaceState(root, { owner: "@acme", agents: ["claude-code"] });
    const settings = path.join(root, "axm.json");
    fs.writeFileSync(
      settings,
      JSON.stringify({
        owner: "@acme",
        agents: ["claude-code"],
        hooks: { audit: { source: "workspace", enabled: true } },
      }),
    );
    const pkg = path.join(root, "hooks", "audit");
    fs.mkdirSync(path.join(pkg, "src"), { recursive: true });
    fs.mkdirSync(path.join(pkg, "fixtures"));
    const script = "process.stdout.write(process.argv[2]);";
    fs.writeFileSync(path.join(pkg, "src", "hook.cjs"), script);
    fs.writeFileSync(path.join(pkg, "fixtures", "input.json"), '{"hook_event_name":"PreToolUse"}');
    for (const [name, value] of [
      ["one", "public"],
      ["two", "other"],
    ] as const)
      fs.writeFileSync(path.join(pkg, "fixtures", name + ".txt"), value);
    const manifest = JSON.stringify({
      owner: "@acme",
      type: "hook",
      name: "audit",
      version: "1.0.0",
      configuration: { label: { type: "string", default: "default" } },
      bindings: { audit: { event: "native", effects: [], coverage: "matched", onFailure: "host" } },
      implementations: [
        {
          id: "claude",
          protocol: "claude-code",
          bindings: [
            {
              id: "audit",
              event: "PreToolUse",
              handler: {
                type: "command",
                runtime: "node",
                entrypoint: "src/hook.cjs",
                args: [{ config: "label" }],
              },
            },
          ],
        },
      ],
      fixtures: ["one", "two"].map((id) => ({
        id,
        implementation: "claude",
        binding: "audit",
        input: "fixtures/input.json",
        expect: { exitCode: 0, stdout: "fixtures/" + id + ".txt" },
      })),
    });
    fs.writeFileSync(path.join(pkg, "hook.json"), manifest);
    const run = (...args: string[]) =>
      fixture.run(["hooks", ...args, "--quiet", "--json", "--non-interactive"]);
    for (const [selected, label, passed] of [
      ["one", "public", true],
      ["two", "public", false],
      ["two", "other", true],
    ] as const) {
      const result = await run(
        "test",
        pkg,
        "--fixture",
        selected,
        "--configuration",
        JSON.stringify({ label }),
      );
      expect(result.exitCode, result.stdout + result.stderr).toBe(passed ? 0 : 1);
      expect(JSON.parse(result.stdout)).toMatchObject({
        ok: passed,
        result: {
          passed,
          fixtures: [
            {
              fixture: selected,
              observedExitCode: 0,
              stdoutMatches: passed,
              outcome: passed ? "passed" : "failed",
            },
          ],
        },
      });
    }
    writeWorkspaceState(fixture.selected, { owner: "@acme", agents: ["claude-code"] });
    const install = (label: string | number, ...flags: string[]) =>
      fixture.run([
        "-C",
        fixture.selected,
        "hooks",
        "install",
        pkg,
        "--hook",
        "audit",
        "--configuration",
        JSON.stringify({ label }),
        ...flags,
        "--json",
        "--quiet",
        "--non-interactive",
      ]);
    const initial = snapshotTree(fixture.selected);
    const wrong = await install(77, "--preview");
    expect(wrong.exitCode, wrong.stdout).toBe(9);
    expect(JSON.parse(wrong.stdout)).toMatchObject({ ok: false, code: "validation" });
    const agreed = await install("selected", "--preview");
    expect(agreed.exitCode, agreed.stdout).toBe(0);
    expect(JSON.parse(agreed.stdout)).toMatchObject({
      ok: true,
      mode: "preview",
      result: { units: [{ id: "hook:audit" }] },
    });
    const pending = await install("selected");
    expect(pending.exitCode, pending.stdout).toBe(2);
    expect(JSON.parse(pending.stdout)).toMatchObject({
      result: { blocking: { subject: "external-execution-changes" } },
    });
    expect(snapshotTree(fixture.selected)).toEqual(initial);
    const installed = await install("selected", "--accept-execution-changes");
    expect(installed.exitCode, installed.stdout).toBe(0);
    expect(
      JSON.parse(fs.readFileSync(path.join(fixture.selected, "axm.json"), "utf8")),
    ).toMatchObject({
      hooks: { audit: { source: pkg, configuration: { label: "selected" } } },
    });
    expect(
      fs.readFileSync(path.join(fixture.selected, ".claude", "settings.json"), "utf8"),
    ).toContain("selected");
    const before = snapshotTree(root);
    const args = [
      "configure",
      "audit",
      "--configuration",
      '{"label":"configured"}',
      "--accept-execution-changes",
    ];
    const preview = await run(...args, "--preview");
    expect(preview.exitCode, preview.stdout + preview.stderr).toBe(0);
    expect(snapshotTree(root)).toEqual(before);
    const applied = await run(...args);
    expect(applied.exitCode, applied.stdout + applied.stderr).toBe(0);
    expect(JSON.parse(fs.readFileSync(settings, "utf8"))).toMatchObject({
      hooks: { audit: { source: "workspace", configuration: { label: "configured" } } },
    });
    expect(fs.readFileSync(path.join(pkg, "hook.json"), "utf8")).toBe(manifest);
    expect(fs.readFileSync(path.join(pkg, "src", "hook.cjs"), "utf8")).toBe(script);
    const target = ["--path", "hooks/audit/hook.json", "--agent", "claude-code"];
    const show = await run("show", ...target);
    expect(show.exitCode, show.stdout).toBe(0);
    expect(JSON.parse(show.stdout)).toMatchObject({
      result: {
        requests: [{ kind: "path", resolution: "resolved" }],
        items: [
          {
            identity: { name: "audit", fqn: "@acme/hooks/audit" },
            editing: { kind: "authored-source" },
            observed: { state: "present" },
          },
        ],
      },
    });
    const check = await run("check", ...target, "--checks", "lint", "--strict");
    expect(check.exitCode, check.stdout).toBe(0);
    expect(JSON.parse(check.stdout)).toMatchObject({
      result: {
        strict: true,
        checks: ["lint"],
        verdict: { ok: true },
        selection: { requests: [{ resolution: "resolved", input: "hooks/audit/hook.json" }] },
      },
    });
    const missing = await run("show", "--path", "hooks/absent/hook.json");
    expect(missing.exitCode).not.toBe(0);
    expect(JSON.parse(missing.stdout)).toMatchObject({ ok: false, result: { items: [] } });
  } finally {
    fixture.cleanup();
  }
}, 120_000);
