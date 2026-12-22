import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import * as Schema from "effect/Schema";
import { expect, it } from "vitest";
import { snapshotTree } from "@agentxm/test-support";
import { cliArtifact } from "./cli-artifact.js";
import { runCli } from "./utils.js";
import { makeEnvironmentProcessFixture } from "./test-support/environment-process-fixture.js";

const discovery = Schema.fromJsonString(
  Schema.Struct({
    result: Schema.Struct({
      candidateCount: Schema.Number,
      coverage: Schema.Struct({ local: Schema.String }),
      items: Schema.Array(
        Schema.Struct({
          extensions: Schema.Array(
            Schema.Struct({
              nativeName: Schema.optional(Schema.String),
              recommended: Schema.Boolean,
              embedded: Schema.NullOr(Schema.Boolean),
              previews: Schema.Array(Schema.Array(Schema.String)),
            }),
          ),
        }),
      ),
    }),
  }),
);
const packed = Schema.fromJsonString(
  Schema.Array(
    Schema.Struct({
      filename: Schema.String,
      files: Schema.Array(Schema.Struct({ path: Schema.String })),
    }),
  ),
);
const file = (root: string, relative: string, contents: string) => {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, contents);
};
const read = (target: string) => fs.readFileSync(target, "utf8");
const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const body = (name: string) =>
  "---\nname: " + name + "\ndescription: Local review\n---\n# " + name + "\n";

it("discovers a packed alias, adopts one payload and replays only its accepted bytes", async () => {
  const fixture = makeEnvironmentProcessFixture(runCli);
  const { root, invoking: project, selected: second } = fixture;
  const publisher = path.join(root, "library");
  const npm = (cwd: string, args: string[]) =>
    execFileSync("npm", args, {
      cwd,
      encoding: "utf8",
      env: {
        HOME: fixture.platformHome,
        PATH: process.env["PATH"],
        npm_config_update_notifier: "false",
        npm_config_offline: "true",
        npm_config_ignore_scripts: "true",
        npm_config_audit: "false",
        npm_config_fund: "false",
        npm_config_userconfig: path.join(root, "empty.npmrc"),
      },
    });
  const exchanges: unknown[] = [];
  const text = (data: string) => data.replaceAll(root, "<fixture>");
  const state = (cwd: string) => {
    const digest = (p: string) => (fs.existsSync(p) ? hash(read(p)) : null);
    return {
      settings: digest(path.join(cwd, "axm.json")),
      lock: digest(path.join(cwd, "axm.lock")),
      destinations: [".agents", ".claude"].map((agent) => {
        const dir = path.join(cwd, agent, "skills/review");
        return {
          agent,
          body: digest(path.join(dir, "SKILL.md")),
          target: fs.existsSync(dir) ? text(fs.realpathSync(dir)) : null,
        };
      }),
    };
  };
  const run = async (args: ReadonlyArray<string>, cwd = project, refusal = false) => {
    const before = state(cwd);
    const result = await fixture.run(cwd === project ? args : ["-C", cwd, ...args], {
      PATH: path.join(root, "traps") + path.delimiter + (process.env["PATH"] ?? ""),
      AXM_TELEMETRY: "0",
    });
    exchanges.push({
      args: args.map(text),
      cwd: text(cwd),
      exit: result.exitCode,
      before,
      after: state(cwd),
      stdout: text(result.stdout),
      ...(!refusal ? {} : { stderr: text(result.stderr) }),
    });
    expect(result.exitCode !== 0, result.stdout + result.stderr).toBe(refusal);
    return result.stdout;
  };
  try {
    file(
      publisher,
      "package.json",
      JSON.stringify({
        name: "widget-kit",
        version: "3.2.0",
        scripts: { postinstall: "node throw.js" },
        agentExtensions: [
          { ref: "@acme/skills/review", source: { type: "package", path: "skills/review" } },
          { ref: "@acme/skills/invalid", source: { type: "package", path: "../outside" } },
          { ref: "@acme/skills/custom", source: { type: "package", path: "manual/custom" } },
        ],
      }),
    );
    file(publisher, "throw.js", "throw Error('Unexpected execution')");
    file(publisher, "skills/review/SKILL.md", body("review"));
    file(publisher, "skills/review/assets/check", "example");
    file(publisher, ".agents/skills/maintain/SKILL.md", body("maintain"));
    file(publisher, "manual/custom/SKILL.md", body("custom"));
    const npmVersion = npm(publisher, ["--version"]).trim();
    expect(npmVersion).toBe("11.21.3");
    const artifact = Schema.decodeUnknownSync(packed)(npm(publisher, ["pack", "--json"]))[0];
    if (!artifact) throw Error("Missing local package");
    const names = artifact.files.map((item) => item.path).sort();
    expect(names).toEqual([
      ".agents/skills/maintain/SKILL.md",
      "manual/custom/SKILL.md",
      "package.json",
      "skills/review/SKILL.md",
      "skills/review/assets/check",
      "throw.js",
    ]);
    const manifest = JSON.stringify({
      name: "consumer",
      dependencies: { widgets: "file:../library/" + artifact.filename },
    });
    file(project, "package.json", manifest);
    npm(project, ["install"]);
    const installed = path.join(project, "node_modules/widgets");
    const archiveState = snapshotTree(installed);
    const pmLock = read(path.join(project, "package-lock.json"));
    file(project, "skills/review/SKILL.md", "decoy");
    file(root, "foreign/SKILL.md", "other manager");
    const foreign = path.join(project, ".claude/skills/foreign");
    fs.mkdirSync(path.dirname(foreign), { recursive: true });
    fs.symlinkSync(path.join(root, "foreign"), foreign, "dir");
    for (const tool of ["npm", "pnpm", "yarn", "git", "node"]) {
      file(root, "traps/" + tool, '#!/bin/sh\necho "$0" >> "' + root + '/called"\nexit 93\n');
      fs.chmodSync(path.join(root, "traps", tool), 0o755);
    }
    // No AXM state or recommendations. Only the selected project is in scope.
    const shallow = [
      ["root", ".", "root"],
      ["one", "skills/a", "a"],
      ["two", "dist/skills/b", "b"],
      ["three", ".agents/skills/c", "c"],
    ] as const;
    file(
      second,
      "package.json",
      JSON.stringify({ dependencies: Object.fromEntries(shallow.map(([key]) => [key, "^1"])) }),
    );
    for (const [key, directory, name] of shallow) {
      const dependency = path.join(second, "node_modules", key);
      file(dependency, "package.json", JSON.stringify({ name: key, version: "1.1.0" }));
      file(
        dependency,
        directory + "/SKILL.md",
        body(name).replace("Local review", "$(echo injected)"),
      );
    }
    const unconfigured = snapshotTree(second);
    const four = Schema.decodeUnknownSync(discovery)(
      await run(["discover", "--json"], second),
    ).result;
    expect(four.candidateCount).toBe(4);
    expect(four.coverage.local).toBe("complete");
    for (const [key, directory, name] of shallow) {
      expect(four.items.flatMap((item) => item.extensions)).toContainEqual({
        nativeName: name,
        embedded: true,
        recommended: false,
        previews: [
          [
            "axm",
            "skills",
            "install",
            "package:npm/" + key + "//" + directory,
            "--preview",
            "--directory",
            second,
          ],
        ],
      });
    }
    expect(await run(["discover"], second)).not.toContain("injected");
    expect(snapshotTree(second)).toEqual(unconfigured);
    fs.rmSync(path.join(second, "node_modules"), { recursive: true });
    fs.unlinkSync(path.join(second, "package.json"));
    const initial = snapshotTree(project);
    const human = await run(["discover"]);
    const report = Schema.decodeUnknownSync(discovery)(await run(["discover", "--json"])).result;
    expect(report.candidateCount).toBe(3);
    expect(report.coverage.local).toBe("incomplete");
    const candidates = report.items.flatMap((item) => item.extensions);
    for (const name of ["custom", "maintain", "review"]) {
      expect(human).toContain(name);
      expect(candidates.find((c) => c.nativeName === name)).toMatchObject({
        embedded: true,
        recommended: name !== "maintain",
      });
    }
    const argv = candidates.find((c) => c.nativeName === "review")?.previews[0];
    if (argv?.[0] !== "axm") throw Error("Missing preview action");
    const locator = argv[3];
    if (!locator) throw Error("Missing dependency locator");
    const preview = await run(argv.slice(1));
    expect(preview).toContain("widget-kit@3.2.0");
    expect(preview).toContain("agent_extensions/");
    expect(await run(["install", locator, "--preview"])).toContain("widget-kit@3.2.0");
    expect(
      await run(["install", locator, "--scope", "user", "--preview", "--json"], project, true),
    ).toContain("project root");
    expect(snapshotTree(project)).toEqual(initial);
    const install = [
      ...argv.slice(1).filter((arg) => arg !== "--preview"),
      "--json",
      "--non-interactive",
    ];
    const collision = path.join(project, ".claude/skills/review");
    fs.symlinkSync(path.join(root, "foreign"), collision, "dir");
    await run(install, project, true);
    expect(fs.readlinkSync(collision)).toBe(path.join(root, "foreign"));
    fs.unlinkSync(collision);
    await run(install);
    const lock = read(path.join(project, "axm.lock"));
    expect(lock).toContain("pkg:npm/widget-kit@3.2.0");
    expect(lock).not.toContain(root);
    const settings = read(path.join(project, "axm.json"));
    for (const agent of [".agents", ".claude"]) {
      const target = path.join(project, agent, "skills/review");
      expect(read(path.join(target, "SKILL.md"))).toBe(body("review"));
      expect(read(path.join(target, "assets/check"))).toBe("example");
      expect(fs.realpathSync(target)).not.toContain("node_modules");
      for (const sibling of ["custom", "maintain"])
        expect(fs.existsSync(path.join(target, "..", sibling))).toBe(false);
    }
    expect(snapshotTree(installed)).toEqual(archiveState);
    expect(read(path.join(project, "package-lock.json"))).toBe(pmLock);
    expect(await run(install)).toContain('"outcome":"no-op"');
    await run(["list", "--json"]);
    expect(await run(["show", "review", "--json"])).toContain("pkg:npm/widget-kit@3.2.0");
    await run(["check", "--json"]);
    expect(await run(["lock", "export", "--format", "cyclonedx"])).toContain(
      "pkg:npm/widget-kit@3.2.0",
    );
    const hoist = path.join(root, "node_modules/widgets");
    fs.cpSync(installed, hoist, { recursive: true });
    for (const [p, content] of [
      ["package.json", manifest],
      ["axm.json", settings],
      ["axm.lock", lock],
    ] as const)
      file(second, p, content);
    expect(await run(["discover", "--json"], second)).toContain("pkg:npm/widget-kit@3.2.0");
    const corrupt = lock.replace("pkg:npm/widget-kit@3.2.0", "pkg:npm/substitute@3.2.0");
    file(second, "axm.lock", corrupt);
    await run(["sync", "--json"], second, true);
    expect(read(path.join(second, "axm.lock"))).toBe(corrupt);
    file(second, "axm.lock", lock);
    await run(["sync", "--json"], second);
    expect(read(path.join(second, ".claude/skills/review/SKILL.md"))).toBe(body("review"));
    expect(read(path.join(second, "axm.lock"))).toBe(lock);
    fs.rmSync(hoist, { recursive: true });
    fs.rmSync(installed, { recursive: true });
    await run(["sync", "--json"]);
    expect(read(path.join(project, ".agents/skills/review/SKILL.md"))).toBe(body("review"));
    expect(
      Schema.decodeUnknownSync(discovery)(await run(["discover", "--json"])).result.candidateCount,
    ).toBe(0);
    fs.rmSync(path.join(second, "agent_extensions"), { recursive: true });
    fs.unlinkSync(path.join(second, "axm.lock"));
    fs.cpSync(path.join(publisher, "skills"), path.join(hoist, "skills"), { recursive: true });
    file(hoist, "package.json", read(path.join(publisher, "package.json")));
    await run(["sync", "--json"], second, true);
    expect(fs.existsSync(path.join(second, "axm.lock"))).toBe(false);
    file(second, "axm.lock", lock);
    fs.rmSync(hoist, { recursive: true });
    for (const drift of ["missing", "identity", "version", "tree"]) {
      if (drift !== "missing") {
        file(
          hoist,
          "package.json",
          JSON.stringify({
            name: drift === "identity" ? "replacement" : "widget-kit",
            version: drift === "version" ? "3.3.0" : "3.2.0",
          }),
        );
        file(hoist, "skills/review/SKILL.md", body("review") + (drift === "tree" ? "changed" : ""));
        file(hoist, "skills/review/assets/check", "example");
      }
      if (drift === "identity") {
        await run(["skills", "update", "review", "--json"], project, true);
        await run(["sync", "--json"], project);
        expect(read(path.join(project, "axm.lock"))).toBe(lock);
      }
      await run(["sync", "--json"], second, true);
      expect(read(path.join(second, "axm.lock"))).toBe(lock);
      expect(fs.existsSync(path.join(second, ".agents/skills/review/SKILL.md"))).toBe(false);
    }
    await run(["skills", "update", "review", "--non-interactive", "--json"], project, true);
    expect(read(path.join(project, "axm.lock"))).toBe(lock);
    file(hoist, "package.json", JSON.stringify({ name: "widget-kit", version: "3.3.0" }));
    file(hoist, "skills/review/SKILL.md", body("review"));
    expect(await run(["discover", "--json"])).toContain("pkg:npm/widget-kit@3.3.0");
    expect(await run(["skills", "update", "review", "--preview"])).toContain("content unchanged");
    file(hoist, "skills/review/SKILL.md", body("review") + "changed");
    await run(install, project, true);
    await run(["sync", "--json"]);
    expect(read(path.join(project, "axm.lock"))).toBe(lock);
    expect(await run(["skills", "update", "review", "--preview"])).toContain("content changed");
    const updated = snapshotTree(hoist);
    await run(["skills", "update", "review", "--json"]);
    expect(read(path.join(project, "axm.lock"))).toContain("pkg:npm/widget-kit@3.3.0");
    expect(read(path.join(project, ".claude/skills/review/SKILL.md"))).toBe(
      body("review") + "changed",
    );
    await run(["skills", "update", "review", "--reinstall", "--json"]);
    for (const action of ["disable", "enable", "uninstall"]) {
      await run(["skills", action, "review", "--json", "--non-interactive"]);
      expect(fs.existsSync(path.join(collision, "SKILL.md"))).toBe(action === "enable");
    }
    expect(fs.readlinkSync(foreign)).toBe(path.join(root, "foreign"));
    expect(read(path.join(foreign, "SKILL.md"))).toBe("other manager");
    expect(snapshotTree(hoist)).toEqual(updated);
    expect(read(path.join(project, "package.json"))).toBe(manifest);
    const invocations = fs.existsSync(path.join(root, "called"))
      ? read(path.join(root, "called")).trim().split("\n")
      : [];
    expect(invocations).toEqual([]);
    const evidence = path.resolve(import.meta.dirname, "../../../test-results/cli-e2e");
    file(
      evidence,
      "embedded.json",
      JSON.stringify(
        {
          runtime: cliArtifact.runtime,
          node: process.version,
          npm: npmVersion,
          packed: names,
          settings,
          lock,
          exchanges,
          invocations,
          foreign: "preserved",
          software: "preserved",
        },
        null,
        2,
      ),
    );
  } finally {
    fixture.cleanup();
  }
}, 180000);
