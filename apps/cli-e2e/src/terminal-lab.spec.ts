import * as fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { createTempDir, runCommand, isolatedCliEnvironment } from "@agentxm/client-e2e-utils";
import { defineSpecification } from "@agentxm/specification-metadata";
import { runInTestScope } from "./test-support/fixture-process.js";
import { Keys } from "@agentxm/test-support/key-steps";
import { ptyIsSupported, runUnderPtyEffect } from "@agentxm/test-support/pty";

export const specification = defineSpecification({
  requirement: "tooling/terminal-lab-live-scenarios",
  title: "The terminal lab runs the source CLI in disposable projects through exit",
  statement:
    "Named live scenarios shall run the source CLI with isolated project and home state, preserve direct output channels and command outcomes, deliver scripted Ctrl+C as a signal during work or a key to a raw prompt, distinguish completed inspection from failed input or capture, and release temporary resources after success, failure or interruption. Recovery shall reuse the affected project only on explicit selection.",
  class: "functional",
  role: "supporting",
  goals: ["dependable-change-process"],
  boundary: "process",
  boundaryRationale:
    "The lab itself runs from source. Child stream routing, real registry traffic, signals, terminal input and cleanup require separate processes and native files.",
  methods: ["example"],
  derivedFrom: ["tooling/terminal-lab-observations"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const entry = fileURLToPath(new URL("../../cli/scripts/lab/main.ts", import.meta.url));
const scenario = async (...args: string[]) => {
  const root = createTempDir("axm-lab-test-");
  try {
    const result = await runCommand(
      "bun",
      ["--conditions=axm-source", entry, "scenario", ...args],
      {
        cwd: root.path,
        exactOutput: true,
        env: {
          HOME: root.path,
          AXM_USER_HOME: root.path,
          TMPDIR: root.path,
          TMP: root.path,
          TEMP: root.path,
          AXM_TOKEN: "inherited-token",
          AXM_TOKEN_FILE: "missing-token-file",
        },
      },
    );
    expect(
      fs
        .readdirSync(root.path)
        .filter(
          (name) =>
            name.startsWith("axm-lab-") ||
            ["axm.json", "axm.lock", ".agents", ".axm"].includes(name),
        ),
    ).toEqual([]);
    expect(result.stdout + result.stderr).not.toMatch(/inherited-token|e2e-test-token/);
    return result;
  } finally {
    root.cleanup();
  }
};

describe("Live terminal lab", () => {
  it("keeps both direct machine channels free of lab text and returns the command failure", async () => {
    const result = await scenario("error", "--", "--json");
    expect(result.exitCode).toBe(3);
    expect(JSON.parse(result.stdout)).toBeTruthy();
    for (const event of result.stderr.trim().split("\n").filter(Boolean))
      expect(JSON.parse(event)).toBeTruthy();
  });
  it("observes the retry from the same run as both JSON channels", async () => {
    const result = await scenario("install-retry", "--inspect", "pipes", "--", "--json");
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain("stdout · valid JSON");
    expect(result.stdout).toContain("stderr · valid JSON lines");
    expect(result.stdout).toContain("retry observed · capture complete");
  });
  for (const name of ["sync-partial", "sync-interrupt"])
    it.skipIf(!ptyIsSupported)(
      "recovers only missing projections and resets the next picker run for " + name,
      async ({ signal }) => {
        const root = createTempDir("axm-picker-");
        try {
          const enter = { send: Keys.enter.sequence };
          const down = { send: Keys.down.sequence };
          const result = await runInTestScope(
            runUnderPtyEffect(
              { runtime: "binary", path: "bun" },
              ["--conditions=axm-source", entry],
              {
                cwd: root.path,
                env: isolatedCliEnvironment({
                  HOME: root.path,
                  AXM_USER_HOME: root.path,
                  TMPDIR: root.path,
                  TERM: "xterm-256color",
                }),
                actions: [
                  { awaiting: "Choose an example" },
                  { send: name },
                  enter,
                  { awaiting: "Recover here" },
                  down,
                  enter,
                  { awaiting: "Repeat fresh" },
                  down,
                  enter,
                  { awaiting: "Recover here" },
                  enter,
                  { awaiting: "Repeat fresh" },
                  enter,
                  { awaiting: "Choose an example" },
                  { send: Keys.interrupt.sequence },
                ],
              },
            ),
            signal,
          );
          expect(result.timedOut).toBe(false);
          expect(result.actions.every((a) => a.matched)).toBe(true);
          const [first, second] = result.transcript.split("recovery in same project");
          expect(second).toContain("triage fetched on recovery");
          expect(second).toMatch(/AXM\s+exit 0/u);
          expect(second).toContain("+ .agents/skills/triage");
          expect(first).not.toContain("+ .agents/skills/triage");
          if (name === "sync-partial") {
            expect(first).toMatch(/AXM\s+exit 1\b/u);
            expect(first).toContain("+ axm.lock");
            expect(first).toContain("+ .agents/skills/review");
            expect(second?.split("Repeat fresh")[0]).not.toMatch(/[+~-] \.agents\/skills\/review/u);
            expect(result.transcript.match(/\+ \.agents\/skills\/review/gu)).toHaveLength(2);
            expect(result.transcript).toContain("registry read access");
            expect(result.transcript.match(/denial observed/gu)).toHaveLength(2);
          } else {
            expect(first).toMatch(/AXM\s+exit 130/u);
            expect(first).toMatch(/Protected workspace\s+Unchanged/u);
            expect(second).toContain("+ axm.lock");
            expect(second).toContain("+ .agents/skills/review");
            expect(result.transcript.match(/archive held/gu)).toHaveLength(2);
          }
          expect(result.transcript.match(/\+ \.agents\/skills\/triage/gu)).toHaveLength(1);
          expect(result.transcript).toContain("triage fetched on recovery");
          expect(result.transcript).not.toMatch(
            /previous source=|proposed version=|exact-content authorization/u,
          );
          expect(fs.readdirSync(root.path).filter((name) => name.startsWith("axm-lab-"))).toEqual(
            [],
          );
        } finally {
          root.cleanup();
        }
      },
    );

  it.skipIf(!ptyIsSupported)(
    "interrupts a real transfer on Ctrl+C before applying changes",
    async () => {
      const result = await scenario(
        "install-steady",
        "--inspect",
        "tty",
        "--size",
        "40x12",
        "--steps",
        "await:Fetching,ctrl+c",
      );
      expect(result.exitCode).toBe(130);
      expect(result.stdout).toContain("Interrupted");
      expect(result.stdout).toContain("Protected workspace\nUnchanged");
      expect(result.stdout).toContain("canonical mode and echo restored true");
      expect(result.stdout).toContain("cursor restored true");
      expect(result.stdout).not.toContain("Installed 1 skill");
    },
  );

  it("reports a held request and a real interruption without protected changes", async () => {
    const result = await scenario("sync-interrupt", "--inspect", "pipes");
    expect(result.exitCode).toBe(130);
    expect(result.stdout).toContain("Sent SIGINT");
    expect(result.stdout).toContain("no changes made");
    expect(result.stdout).toContain("Run the command again");
    expect(result.stdout).not.toMatch(/previous source=|proposed version=/u);
    expect(result.stdout).toContain("Protected workspace\nUnchanged");
    expect(result.stdout).toContain("archive held · capture complete");
  });
  it.skipIf(!ptyIsSupported)(
    "reports a missed input separately from a successful command",
    async () => {
      const result = await scenario("preview", "--inspect", "tty", "--steps", "await:unreachable");
      expect(result.exitCode).toBe(1);
      expect(result.stdout).toContain("AXM   exit 0");
      expect(result.stdout).toContain("incomplete — unmatched step");
      expect(result.stdout).toContain("Protected workspace\nUnchanged");
    },
  );
});
