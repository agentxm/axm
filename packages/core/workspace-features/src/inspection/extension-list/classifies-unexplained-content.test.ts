import { makeRegistrySkillLockEntry } from "@agentxm/workspace-kernel/workspace-state/testing";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import * as fs from "node:fs";
import * as nodePath from "node:path";

import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { ListExtensions } from "./list-extensions.js";
import { makeInspectionFixture } from "../testing.js";

const skillManifest = (name: string): string =>
  JSON.stringify({ owner: "@acme", type: "skill", name, version: "1.0.0" }, null, 2);

const skillMd = (name: string): string =>
  `---\nname: ${name}\ndescription: ${name} guidance\n---\n# ${name}\n`;

describe("Unexplained content classification", () => {
  it.effect("tells leftover, undeclared, and unmanaged content apart in a project", () => {
    const fixture = makeInspectionFixture({
      settings: { owner: "@acme" },
      lockfile: {
        skills: {
          stale: makeRegistrySkillLockEntry({ owner: decodeHandleSync("@acme"), name: "stale" }),
        },
      },
      files: {
        "agent_extensions/registry.agentxm.ai/@acme/skills/stale/skill.json":
          skillManifest("stale"),
        "agent_extensions/registry.agentxm.ai/@acme/skills/stale/src/SKILL.md": skillMd("stale"),
        "skills/drafted/skill.json": skillManifest("drafted"),
        "skills/drafted/src/SKILL.md": skillMd("drafted"),
        ".agents/skills/native/SKILL.md": skillMd("native"),
      },
    });
    return fixture
      .provide(
        Effect.gen(function* () {
          const all = yield* ListExtensions.query({ filter: "all" });
          const management = Object.fromEntries(
            all.items.map((item) => [item.name, item.management]),
          );
          expect(management).toEqual({
            stale: "leftover",
            drafted: "undeclared",
            native: "unmanaged",
          });
          const states = Object.fromEntries(
            all.items.map((item) => [item.name, item.assessment.state]),
          );
          expect(states).toEqual({
            stale: "not-checked",
            drafted: "not-checked",
            native: "not-checked",
          });

          for (const filter of ["outdated", "deprecated"] as const) {
            const assessed = yield* ListExtensions.query({ filter });
            // Only the native content remains unassessable; leftover and
            // undeclared packages are not applicable rather than unknown.
            expect(assessed.coverage, filter).toEqual({
              eligible: 1,
              checked: 0,
              unknown: 1,
              notApplicable: 2,
            });
          }
          expect(fixture.requests).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

  it.effect("classifies an installed package the user workspace does not configure", () => {
    const fixture = makeInspectionFixture({
      scope: "user",
      settings: {},
      lockfile: {
        skills: {
          stale: makeRegistrySkillLockEntry({ owner: decodeHandleSync("@acme"), name: "stale" }),
        },
      },
    });
    const write = (relativePath: string, contents: string) => {
      const file = nodePath.join(fixture.workspaceRoot, relativePath);
      fs.mkdirSync(nodePath.dirname(file), { recursive: true });
      fs.writeFileSync(file, contents);
    };
    write(
      "agent_extensions/registry.agentxm.ai/@acme/skills/stale/skill.json",
      skillManifest("stale"),
    );
    write("agent_extensions/registry.agentxm.ai/@acme/skills/stale/src/SKILL.md", skillMd("stale"));
    return fixture
      .provide(
        Effect.gen(function* () {
          const all = yield* ListExtensions.query({ types: ["skill"], filter: "all" });
          expect(all.items).toEqual([
            expect.objectContaining({ name: "stale", management: "leftover" }),
          ]);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});
