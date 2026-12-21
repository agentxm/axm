import { NativePlatformTest } from "@agentxm/workspace-kernel/locations/testing";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import { ListExtensions } from "./extension-list/list-extensions.js";
import { makeInspectionFixture } from "./testing.js";
import { listByType } from "./type-list/type-lists.js";

/** An uninitialized workspace: no settings, no accepted resolution state. */
const uninitialized = () => makeInspectionFixture();

describe("Local inventory before setup", () => {
  it.effect("root list reports an empty inventory and writes nothing", () => {
    const fixture = uninitialized();
    return fixture
      .provide(
        Effect.gen(function* () {
          const result = yield* ListExtensions.query({ filter: "all" });
          expect(result).toMatchObject({ items: [], count: 0, totalCount: 0 });
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("axm.lock")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

  it.effect("finds a native skill without taking ownership", () => {
    const fixture = uninitialized();
    fixture.writeFile(
      ".agents/skills/native-only/SKILL.md",
      "---\nname: native-only\ndescription: Native guidance\n---\n# Native\n",
    );
    return fixture
      .provide(
        Effect.gen(function* () {
          const inventory = yield* listByType({ type: "skill" });
          expect(inventory).toMatchObject({
            count: 1,
            managementCounts: { unmanaged: 1 },
            items: [
              {
                name: "native-only",
                management: "unmanaged",
                installed: true,
              },
            ],
          });
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("axm.lock")).toBe(false);
          expect(fixture.readFile(".agents/skills/native-only/SKILL.md")).toContain("# Native");
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });

  // The MCP list also reads settings entries, desired state, and native agent
  // configuration; the other typed lists share the skill list's inventory read.
  it.effect("mcps list", () => {
    const fixture = uninitialized();
    return fixture
      .provide(
        Effect.gen(function* () {
          const inventory = yield* listByType({ type: "mcp-server" });
          expect(inventory).toMatchObject({ items: [], count: 0 });
          expect(fixture.exists("axm.json")).toBe(false);
          expect(fixture.exists("axm.lock")).toBe(false);
        }),
      )
      .pipe(Effect.provide(NativePlatformTest), Effect.ensuring(Effect.sync(fixture.cleanup)));
  });
});
