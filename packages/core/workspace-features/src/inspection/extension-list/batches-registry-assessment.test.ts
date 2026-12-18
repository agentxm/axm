import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import {
  LockfileReader,
  SettingsReader,
  workspaceQuery,
} from "@agentxm/workspace-kernel/workspace-state";
import { makeRegistrySkillLockEntry } from "@agentxm/workspace-kernel/workspace-state/testing";
import {
  inspectionRegistryUrl,
  makeInspectionFixture,
  publishedSkillSelection,
} from "../testing.js";
import { ListExtensions } from "./list-extensions.js";

describe("Registry assessment batching", () => {
  it.effect("assesses 101 installed identities in protocol-sized batches", () => {
    const count = 101;
    const names = Array.from(
      { length: count },
      (_, index) => `skill-${String(index).padStart(3, "0")}`,
    );
    const fixture = makeInspectionFixture({
      settings: {
        agents: ["claude-code"],
        sources: [{ name: "company", type: "registry", location: inspectionRegistryUrl }],
        skills: Object.fromEntries(
          names.map((name) => [name, `company:@acme/skills/${name}@^1.0.0`]),
        ),
      },
      lockfile: {
        skills: Object.fromEntries(
          names.map((name) => [
            name,
            makeRegistrySkillLockEntry({
              owner: decodeHandleSync("@acme"),
              name,
              endpoint: decodeRegistryEndpointSync(inspectionRegistryUrl),
            }),
          ]),
        ),
      },
      files: Object.fromEntries(
        names.map((name) => [
          `agent_extensions/company/@acme/skills/${name}/SKILL.md`,
          `---\nname: ${name}\ndescription: Assessment fixture\n---\n# Guidance\n`,
        ]),
      ),
      respond: (request) => ({
        body: publishedSkillSelection(request, {
          versions: [
            { version: "1.1.0", published: "2026-02-01T00:00:00.000Z" },
            { version: "1.0.0", published: "2026-01-01T00:00:00.000Z" },
          ],
        }),
      }),
    });
    return fixture
      .provide(
        workspaceQuery(
          Effect.gen(function* () {
            const reader = yield* LockfileReader;
            const lookups: string[] = [];
            let policyReads = 0;
            const list = (filter: "all" | "outdated") =>
              ListExtensions.query({ filter }).pipe(
                Effect.updateService(SettingsReader, (settings) => ({
                  ...settings,
                  minimumReleaseAge: settings.minimumReleaseAge.pipe(
                    Effect.tap(() =>
                      Effect.sync(() => {
                        policyReads++;
                      }),
                    ),
                  ),
                })),
                Effect.provideService(LockfileReader, {
                  ...reader,
                  acceptedEntry: (type, name, options) => {
                    lookups.push(name);
                    return reader.acceptedEntry(type, name, options);
                  },
                }),
              );
            const ordinary = yield* list("all");
            expect(ordinary.count).toBe(count);
            expect(fixture.requests).toHaveLength(0);
            expect(policyReads).toBe(0);
            const ordinaryReads = lookups.splice(0);
            const result = yield* list("outdated");
            expect(policyReads).toBe(1);
            expect([ordinaryReads.length, lookups.length]).toEqual([count, count]);
            expect(ordinaryReads.sort()).toEqual(names);
            expect(lookups.sort()).toEqual(names);
            expect(result.count).toBe(count);
            expect(result.coverage).toMatchObject({ checked: count, unknown: 0 });
            // Records real client requests at the controlled HTTP port, not wire traffic.
            expect(fixture.requests.map((request) => request.selection?.items.length)).toEqual([
              100, 1,
            ]);
            expect(
              fixture.requests
                .flatMap(
                  (request) => request.selection?.items.map((item) => item.identity.name) ?? [],
                )
                .sort(),
            ).toEqual(names);
          }),
        ),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});
