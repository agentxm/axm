/**
 * Shared projection helper test: `buildWorkspaceRecords(...)` lets a
 * disabled direct declaration claim its observed occurrences, so they are never
 * reported as unmanaged. Placeholder declared / locked / observed / pack-member
 * shapes mirror what real subjects supply.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { LockfileReadError } from "../../desired/lockfile/errors.js";
import type { SettingsReadError } from "../../desired/settings/errors.js";
import { buildWorkspaceRecords, type SubjectPolicy } from "../extensions/projection.js";
import type { PackMembershipRef } from "../types.js";

// ---------------------------------------------------------------------------
// Test domain — placeholder declared/locked/observed/pack-member shapes
// ---------------------------------------------------------------------------

interface TestDeclaredEntry {
  readonly name: string;
  readonly source: string;
  readonly enabled: boolean;
}
type TestDeclared = ReadonlyArray<TestDeclaredEntry>;

interface TestLockedEntry {
  readonly name: string;
  readonly source: string;
}
type TestLocked = ReadonlyArray<TestLockedEntry>;

interface TestObservedEntry {
  readonly name: string;
  readonly origin: string;
  readonly path: string;
}
type TestObserved = ReadonlyArray<TestObservedEntry>;

interface TestPackMember {
  readonly name: string;
  readonly pack: PackMembershipRef;
}

interface TestWorkspaceRecord {
  readonly name: string;
  readonly membershipOrigin:
    | { readonly _tag: "direct"; readonly declared: TestDeclaredEntry }
    | {
        readonly _tag: "pack-member";
        readonly member: TestPackMember;
        readonly pack: PackMembershipRef;
      };
  readonly activation: "enabled" | "disabled";
  readonly locked: Option.Option<TestLockedEntry>;
  readonly observed: ReadonlyArray<TestObservedEntry>;
}

interface TestUnmanagedRow {
  readonly name: string;
  readonly observed: TestObservedEntry;
}

const policy: SubjectPolicy<
  TestDeclared,
  TestLocked,
  TestObserved,
  TestPackMember,
  TestWorkspaceRecord,
  TestUnmanagedRow
> = {
  declaredEntries: (declared) => declared,
  declaredName: (entry) => entry.name,
  declaredActivation: (entry) => (entry.enabled ? "enabled" : "disabled"),
  declaresAcquisition: () => true,
  lockedEntries: (locked) => locked,
  lockedName: (entry) => entry.name,
  observedEntries: (observed) => observed,
  observedName: (entry) => entry.name,
  packMember: ({ name, pack }) => ({ name, pack }),
  observationsForRecord: (name, observed) => observed.filter((a) => a.name === name),
  notClaimedBySubjectPolicy: () => true,
  buildWorkspaceRecord: (input) => ({
    name: input.name,
    membershipOrigin: input.membershipOrigin,
    activation: input.activation,
    locked: input.locked,
    observed: input.observed,
  }),
  buildUnmanagedRow: (entry) => ({ name: entry.name, observed: entry }),
};

interface HarnessInput {
  readonly declared: Effect.Effect<Option.Option<TestDeclared>, SettingsReadError>;
  readonly locked: Effect.Effect<Option.Option<TestLocked>, LockfileReadError>;
  readonly observed: Effect.Effect<TestObserved>;
}

const harness = (params: HarnessInput) => buildWorkspaceRecords({ ...params, policy });

describe("buildWorkspaceRecords", () => {
  it.effect("disabled-direct-still-claims-observed: observed entry attached, not unmanaged", () =>
    Effect.gen(function* () {
      const out = yield* harness({
        declared: Effect.succeed(
          Option.some([{ name: "alpha", source: "github:owner/alpha", enabled: false }]),
        ),
        locked: Effect.succeed(Option.none()),
        observed: Effect.succeed([
          { name: "alpha", origin: "claude-code", path: "/ws/.claude/alpha" },
        ]),
      });
      expect(out.records).toHaveLength(1);
      expect(out.records[0]?.activation).toBe("disabled");
      expect(out.records[0]?.observed).toHaveLength(1);
      expect(out.unmanaged).toHaveLength(0);
    }),
  );
});
