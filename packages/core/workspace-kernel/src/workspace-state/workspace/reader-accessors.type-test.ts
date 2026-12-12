import type * as Effect from "effect/Effect";
import type * as Option from "effect/Option";
import { expectTypeOf } from "vitest";
import {
  SettingsReader,
  LockfileReader,
  type LockEntryByType,
  type WorkspaceStateReadFailure,
  type WorkspaceSettingsReadFailure,
} from "../index.js";

expectTypeOf(SettingsReader.configuredAgents).toEqualTypeOf<
  Effect.Effect<ReadonlyArray<string>, WorkspaceSettingsReadFailure, SettingsReader>
>();
expectTypeOf(LockfileReader.acceptedEntry("skill", "review")).toEqualTypeOf<
  Effect.Effect<Option.Option<LockEntryByType["skill"]>, WorkspaceStateReadFailure, LockfileReader>
>();
// @ts-expect-error Entries are indexed by a singular installable type.
void SettingsReader.entries("skills");
