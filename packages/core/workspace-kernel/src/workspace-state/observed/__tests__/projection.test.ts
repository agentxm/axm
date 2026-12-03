/**
 * Shared projection helper test: `projectInstalledExtensions(...)` lets a
 * disabled direct declaration claim its actual occurrences, so they are never
 * reported as unmanaged. Placeholder declared / resolved / actual / pack-member
 * shapes mirror what real subjects supply.
 */

import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { LockfileReadError } from "../../desired/lockfile/errors.js";
import type { SettingsReadError } from "../../desired/settings/errors.js";
import { projectInstalledExtensions, type SubjectPolicy } from "../extensions/projection.js";
import type { InstalledPackRef } from "../types.js";

// ---------------------------------------------------------------------------
// Test domain — placeholder declared/resolved/actual/pack-member shapes
// ---------------------------------------------------------------------------

interface TestDeclaredEntry {
  readonly name: string;
  readonly source: string;
  readonly enabled: boolean;
}
type TestDeclared = ReadonlyArray<TestDeclaredEntry>;

interface TestResolvedEntry {
  readonly name: string;
  readonly source: string;
}
type TestResolved = ReadonlyArray<TestResolvedEntry>;

interface TestActualEntry {
  readonly name: string;
  readonly origin: string;
  readonly path: string;
}
type TestActual = ReadonlyArray<TestActualEntry>;

interface TestPackMember {
  readonly name: string;
  readonly pack: InstalledPackRef;
}

interface TestInstalledRow {
  readonly name: string;
  readonly installationOrigin:
    | { readonly _tag: "direct"; readonly declared: TestDeclaredEntry }
    | {
        readonly _tag: "pack-member";
        readonly member: TestPackMember;
        readonly pack: InstalledPackRef;
      };
  readonly activation: "enabled" | "disabled";
  readonly resolved: Option.Option<TestResolvedEntry>;
  readonly actual: ReadonlyArray<TestActualEntry>;
}

interface TestUnmanagedRow {
  readonly name: string;
  readonly actual: TestActualEntry;
}

const policy: SubjectPolicy<
  TestDeclared,
  TestResolved,
  TestActual,
  TestPackMember,
  TestInstalledRow,
  TestUnmanagedRow
> = {
  declaredEntries: (declared) => declared,
  declaredName: (entry) => entry.name,
  declaredActivation: (entry) => (entry.enabled ? "enabled" : "disabled"),
  declaresAcquisition: () => true,
  resolvedEntries: (resolved) => resolved,
  resolvedName: (entry) => entry.name,
  actualEntries: (actual) => actual,
  actualName: (entry) => entry.name,
  packMember: ({ name, pack }) => ({ name, pack }),
  attachActualToInstalled: (name, actual) => actual.filter((a) => a.name === name),
  notClaimedBySubjectPolicy: () => true,
  buildInstalledRow: (input) => ({
    name: input.name,
    installationOrigin: input.installationOrigin,
    activation: input.activation,
    resolved: input.resolved,
    actual: input.actual,
  }),
  buildUnmanagedRow: (entry) => ({ name: entry.name, actual: entry }),
};

interface HarnessInput {
  readonly declared: Effect.Effect<Option.Option<TestDeclared>, SettingsReadError>;
  readonly resolved: Effect.Effect<Option.Option<TestResolved>, LockfileReadError>;
  readonly actual: Effect.Effect<TestActual>;
}

const harness = (params: HarnessInput) => projectInstalledExtensions({ ...params, policy });

describe("projectInstalledExtensions", () => {
  it.effect("disabled-direct-still-claims-actual: actual entry attached, not unmanaged", () =>
    Effect.gen(function* () {
      const out = yield* harness({
        declared: Effect.succeed(
          Option.some([{ name: "alpha", source: "github:owner/alpha", enabled: false }]),
        ),
        resolved: Effect.succeed(Option.none()),
        actual: Effect.succeed([
          { name: "alpha", origin: "claude-code", path: "/ws/.claude/alpha" },
        ]),
      });
      expect(out.installed).toHaveLength(1);
      expect(out.installed[0]?.activation).toBe("disabled");
      expect(out.installed[0]?.actual).toHaveLength(1);
      expect(out.unmanaged).toHaveLength(0);
    }),
  );
});
