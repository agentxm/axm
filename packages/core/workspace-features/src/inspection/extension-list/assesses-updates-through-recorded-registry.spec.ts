import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as TestClock from "effect/testing/TestClock";
import { defineSpecification } from "@agentxm/specification-metadata";

import { decodeHandleSync } from "@agentxm/extension-model/unstable/extensions/handle";
import * as Schema from "effect/Schema";
import { PackMemberConstraintMapSchema } from "@agentxm/extension-model/unstable/extensions";
import {
  makeRegistryPackLockEntry,
  makeRegistrySkillLockEntry,
} from "@agentxm/workspace-kernel/workspace-state/testing";
import { ListExtensions } from "./list-extensions.js";
import {
  inspectionRegistryUrl,
  makeInspectionFixture,
  makeInstalledSkillFixture,
  publishedSkillSelection,
} from "../testing.js";
import { decodeRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

export const specification = defineSpecification({
  requirement: "cli/list/assesses-updates-through-recorded-registry",
  title: "Update listings use each installation\u2019s recorded Registry",
  statement:
    "When listing outdated extensions, AXM shall assess installed extensions, including disabled installations, against their recorded Registry metadata using the same effective direct and Pack constraints, withdrawal rules and configured age policy as update, reporting newer selectable versions as available and newer matching releases withheld by age with their eligibility time, without acquiring content or mutating the workspace.",
  class: "functional",
  role: "experience",
  goals: ["workspace-intent-fidelity", "machine-automation", "actionable-diagnostics"],
  boundaryRationale:
    "Production inspection reads a native temporary workspace; real files, links and whole-tree snapshots establish inventory and read-only behavior.",
  boundary: "platform",
  methods: ["example", "decision-table"],
  derivedFrom: [
    "cli/update/advances-resolution-within-intent",
    "source-resolution/minimum-release-age-withholds-unaged-releases",
  ],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Recorded Registry update assessment", () => {
  it.effect(
    "distinguishes selectable, withdrawn, held and unavailable releases using metadata alone",
    () => {
      const fixture = makeInstalledSkillFixture();
      const current = { version: "1.0.0", published: "2026-01-01T00:00:00Z" };
      const eligible = { version: "1.1.0", published: "2026-01-02T00:00:00Z" };
      const fresh = { version: "1.2.0", published: "2026-03-03T11:00:00Z" };
      const withdrawn = {
        version: "1.3.0",
        published: "2026-01-03T00:00:00Z",
        yankedAt: "2026-01-04T00:00:00Z",
      };
      const prerelease = { version: "1.4.0-rc.1", published: "2026-01-05T00:00:00Z" };
      const holdback = { version: fresh.version, eligibleAt: "2026-03-04T11:00:00.000Z" };
      return fixture
        .provide(
          Effect.gen(function* () {
            yield* TestClock.setTime(Date.parse("2026-03-03T12:00:00Z"));
            const before = fixture.snapshot();
            for (const { versions, expected } of [
              { versions: [withdrawn, current, prerelease], expected: [] },
              {
                versions: [current, withdrawn, eligible],
                expected: [{ state: "available", selectedVersion: eligible.version }],
              },
              {
                versions: [fresh, current, withdrawn],
                expected: [{ state: "held", selectedVersion: current.version, holdback }],
              },
              {
                versions: [current, fresh, eligible, withdrawn],
                expected: [{ state: "available", selectedVersion: eligible.version, holdback }],
              },
              {
                versions: [withdrawn, eligible, fresh, current],
                expected: [{ state: "available", selectedVersion: eligible.version, holdback }],
              },
              { versions: [fresh], expected: [{ state: "held", holdback }] },
              { versions: [], expected: [{ state: "unknown", reason: expect.any(String) }] },
            ]) {
              fixture.publish({ versions });
              const { items } = yield* ListExtensions.query({ filter: "outdated" });
              expect(
                items.map(({ assessment }) => assessment),
                JSON.stringify(versions),
              ).toMatchObject(expected);
            }
            yield* TestClock.setTime(Date.parse(holdback.eligibleAt));
            fixture.publish({ versions: [fresh, current] });
            const after = yield* ListExtensions.query({ filter: "outdated" });
            expect(after.items).toMatchObject([
              { assessment: { state: "available", selectedVersion: fresh.version } },
            ]);
            expect(fixture.snapshot()).toEqual(before);
            expect(fixture.requests).toHaveLength(8);
            expect(fixture.requests.every((request) => request.selection?.items.length === 1)).toBe(
              true,
            );
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    },
  );

  it.effect(
    "assesses a disabled installation after its Registry publishes a newer matching version",
    () => {
      const fixture = makeInstalledSkillFixture({ enabled: false });
      return fixture
        .provide(
          Effect.gen(function* () {
            yield* TestClock.setTime(Date.parse("2026-03-03T12:00:00Z"));
            fixture.publish({
              versions: [
                { version: "1.1.0", published: "2026-02-01T00:00:00.000Z" },
                { version: "1.0.0", published: "2026-01-01T00:00:00.000Z" },
              ],
            });
            const available = yield* ListExtensions.query({ filter: "outdated" });
            expect(available).toMatchObject({
              filter: "outdated",
              count: 1,
              coverage: { eligible: 1, checked: 1, unknown: 0 },
              items: [
                {
                  name: "review",
                  enabled: false,
                  installed: true,
                  assessment: {
                    state: "available",
                    installedVersion: "1.0.0",
                    selectedVersion: "1.1.0",
                  },
                },
              ],
            });

            // A newer release outside the recorded constraint is not an update.
            fixture.publish({
              versions: [
                { version: "2.0.0", published: "2026-02-01T00:00:00.000Z" },
                { version: "1.0.0", published: "2026-01-01T00:00:00.000Z" },
              ],
            });
            const ineligible = yield* ListExtensions.query({ filter: "outdated" });
            expect(ineligible).toMatchObject({
              count: 0,
              items: [],
              coverage: { eligible: 1, checked: 1, unknown: 0 },
            });

            // Every request went to the recorded Registry source, never elsewhere.
            expect(fixture.requests.length).toBeGreaterThan(0);
            for (const request of fixture.requests)
              expect(request).toMatchObject({
                url: `${inspectionRegistryUrl}/v1/resolutions`,
                selection: {
                  items: [{ identity: { owner: "@acme", type: "skill", name: "review" } }],
                },
              });
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    },
  );

  it.effect("shares the configured exception of a Registry Pack with its member", () =>
    Effect.gen(function* () {
      const owner = decodeHandleSync("@acme");
      const endpoint = decodeRegistryEndpointSync(inspectionRegistryUrl);
      const pack = "@acme/packs/toolkit";
      const fixture = makeInspectionFixture({
        settings: {
          agents: [],
          defaultRegistry: "company",
          sources: [{ name: "company", type: "registry", location: inspectionRegistryUrl }],
          packs: { toolkit: { source: pack, enabled: true } },
          minimumReleaseAgeExclude: [pack],
        },
        lockfile: {
          packs: {
            toolkit: yield* makeRegistryPackLockEntry({
              owner,
              endpoint,
              name: "toolkit",
              dependencies: Schema.decodeUnknownSync(PackMemberConstraintMapSchema)({
                "@acme/skills/review": "^1.0.0",
              }),
            }),
          },
          skills: { review: makeRegistrySkillLockEntry({ owner, endpoint, name: "review" }) },
        },
        files: {
          "agent_extensions/company/@acme/skills/review/SKILL.md":
            "---\nname: review\ndescription: Review guidance\n---\n# Review\n",
        },
        respond: (request) => ({
          body: publishedSkillSelection(request, {
            versions: [
              { version: "1.1.0", published: "2026-03-03T11:00:00Z" },
              { version: "1.0.0", published: "2026-01-01T00:00:00Z" },
            ],
          }),
        }),
      });
      yield* TestClock.setTime(Date.parse("2026-03-03T12:00:00Z"));
      const before = fixture.snapshot();
      const result = yield* fixture
        .provide(ListExtensions.query({ filter: "outdated", types: ["skill"] }))
        .pipe(
          Effect.tap(() => Effect.sync(() => expect(fixture.snapshot()).toEqual(before))),
          Effect.ensuring(Effect.sync(fixture.cleanup)),
        );
      expect(result.items).toMatchObject([
        {
          name: "review",
          assessment: {
            state: "available",
            selectedVersion: "1.1.0",
            exception: { bypassCause: "exclude", exceptionScope: "project", version: "1.1.0" },
          },
        },
      ]);
      expect(fixture.requests).toHaveLength(1);
    }).pipe(Effect.provide(NativePlatformTest)),
  );

  it.effect(
    "assesses a Pack-narrowed member within its effective range, never its declared one",
    () => {
      const fixture = makeInspectionFixture({
        settings: {
          agents: ["claude-code"],
          owner: "@acme",
          sources: [{ name: "company", type: "registry", location: inspectionRegistryUrl }],
          skills: { review: { source: "company:@acme/skills/review@^1.0.0", enabled: true } },
          packs: { narrow: { source: "workspace", enabled: true } },
        },
        lockfile: {
          skills: {
            review: makeRegistrySkillLockEntry({
              owner: decodeHandleSync("@acme"),
              name: "review",
              endpoint: decodeRegistryEndpointSync(inspectionRegistryUrl),
            }),
          },
        },
        files: {
          "agent_extensions/company/@acme/skills/review/SKILL.md":
            "---\nname: review\ndescription: Review guidance\n---\n# Review\n",
          "packs/narrow/pack.json": JSON.stringify({
            owner: "@acme",
            type: "pack",
            name: "narrow",
            version: "1.0.0",
            dependencies: { "@acme/skills/review": "~1.0.0" },
          }),
        },
        respond: (request) => ({
          body: publishedSkillSelection(request, {
            versions: [
              { version: "1.1.0", published: "2026-03-01T00:00:00.000Z" },
              { version: "1.0.5", published: "2026-02-01T00:00:00.000Z" },
              { version: "1.0.0", published: "2026-01-01T00:00:00.000Z" },
            ],
          }),
        }),
      });
      return fixture
        .provide(
          Effect.gen(function* () {
            yield* TestClock.setTime(Date.parse("2026-03-03T12:00:00Z"));
            const available = yield* ListExtensions.query({ filter: "outdated" });
            // The declared `^1.0.0` alone would offer 1.1.0; the Pack's `~1.0.0`
            // narrows the effective range, so `axm update` and this listing agree.
            expect(available).toMatchObject({
              count: 1,
              items: [
                {
                  name: "review",
                  assessment: {
                    state: "available",
                    installedVersion: "1.0.0",
                    selectedVersion: "1.0.5",
                    latestStable: "1.1.0",
                  },
                },
              ],
            });
          }),
        )
        .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
    },
  );
});
