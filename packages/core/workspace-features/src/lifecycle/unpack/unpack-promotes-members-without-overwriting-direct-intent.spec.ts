import * as nodePath from "node:path";

import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import { deriveOperationOutcome } from "@agentxm/workspace-kernel/operations";
import { defineSpecification } from "@agentxm/specification-metadata";
import { snapshotTree } from "@agentxm/workspace-kernel/workspace-state/testing";

import { readSettings } from "../install/test-helpers.js";
import {
  applyUnpack,
  makePackWorld,
  seedAuthoredPackWorkspace,
  MEMBER_VERSION,
  PACK,
} from "./test-helpers.js";

export const specification = defineSpecification({
  requirement: "cli/packs/unpack/promotes-members-without-overwriting-direct-intent",
  title: "Unpack keeps members installed as direct declarations",
  statement:
    "When a person unpacks a configured pack with complete member resolutions, AXM shall preserve its installed leaf members as direct workspace declarations, retain existing direct declarations unchanged, carry a configuration-only member entry's preferences into the declaration it creates rather than treating that entry as an existing declaration, and remove the pack declaration.",
  class: "functional",
  role: "experience",
  goals: ["authoring-and-creation", "workspace-intent-fidelity"],
  boundaryRationale:
    "Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.",
  boundary: "platform",
  methods: ["example", "decision-table"],
  derivedFrom: [],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

const MEMBER_CANONICAL = "agent_extensions/registry.agentxm.ai/@acme/skills";

describe("Unpacking a pack", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  // One member already has a direct declaration and the other does not, so
  // this example both retains existing intent and promotes a bare member.
  for (const direct of [true])
    it.effect(`preserves members with existing direct declarations=${direct}`, () => {
      const world = makePackWorld(cleanups);
      const directEntry = { source: `@acme/skills/review@${MEMBER_VERSION}`, enabled: false };
      return world.workspace
        .provide(
          Effect.gen(function* () {
            yield* seedAuthoredPackWorkspace(
              world,
              direct ? { skills: { review: directEntry } } : {},
            );
            const membersBefore = snapshotTree(
              nodePath.join(world.workspace.root, MEMBER_CANONICAL),
            );

            const resolution = yield* applyUnpack({ name: PACK });

            expect(resolution.name).toBe("Unpack pack");
            expect(deriveOperationOutcome(resolution)).toBe("applied");
            expect(
              resolution.units[0]?.artifact?.targets?.filter(
                (target) => target.change === "updated",
              ),
            ).toEqual([{ path: "axm.json#skill.test-helper", change: "updated" }]);

            const settings = readSettings(world.workspace);
            expect(settings).toMatchObject({
              skills: {
                review: direct ? directEntry : expect.stringContaining("@acme/skills/review"),
                "test-helper": expect.stringContaining("@acme/skills/test-helper"),
              },
            });
            expect(JSON.stringify(settings)).not.toContain(`"${PACK}"`);
            // Member content and accepted resolutions are inherited, not
            // re-acquired: nothing under the members' canonical root moved.
            expect(snapshotTree(nodePath.join(world.workspace.root, MEMBER_CANONICAL))).toEqual(
              membersBefore,
            );
            const lock = world.workspace.readFile("axm.lock");
            expect(lock).toMatch(/^review = /mu);
            expect(lock).toMatch(/^test-helper = /mu);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    });

  it.effect("promotes a member that only carried a configuration entry", () => {
    const world = makePackWorld(cleanups);
    return world.workspace
      .provide(
        Effect.gen(function* () {
          // A preference, not a declaration: it states activation and names no
          // source, so unpack still owes this member a declaration of its own.
          yield* seedAuthoredPackWorkspace(world, { skills: { review: { enabled: false } } });

          const resolution = yield* applyUnpack({ name: PACK });

          expect(deriveOperationOutcome(resolution)).toBe("applied");
          const settings = readSettings(world.workspace);
          expect(settings).toMatchObject({
            skills: {
              review: { source: expect.stringContaining("@acme/skills/review"), enabled: false },
            },
          });
          expect(JSON.stringify(settings)).not.toContain(`"${PACK}"`);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });
});
