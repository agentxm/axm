import { decodeAbsolutePathSync } from "@agentxm/extension-model/unstable/path-types";
import { PackManifestSchema } from "@agentxm/extension-model/unstable/packs/manifest-schema";
import { expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import type * as Schema from "effect/Schema";
import { vi } from "vitest";
import { NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceFileWriteLocksLive } from "../../settlement/live.js";
import { WorkspaceStateTest } from "../testing.js";
import { decodeAuthoredPackManifest, decodePackManifestDocument } from "./pack-manifests.js";
import { workspaceQuery } from "./workspace-operations.js";

const probe = vi.hoisted((): { schema: unknown; calls: number } => ({
  schema: undefined,
  calls: 0,
}));
vi.mock("effect/Schema", async (original) => {
  const schema = await original<typeof Schema>();
  return {
    ...schema,
    decodeUnknownResult: (...args: Parameters<typeof schema.decodeUnknownResult>) => {
      const decode = schema.decodeUnknownResult(...args);
      return (...values: Parameters<typeof decode>) => {
        if (args[0] === probe.schema) probe.calls++;
        return decode(...values);
      };
    },
  };
});

it.effect(
  "strict editing and tolerant evaluation share exact Pack grammar work and preserve their own errors",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.realPath(yield* fs.makeTempDirectoryScoped());
      const state = WorkspaceStateTest({
        scope: "project",
        projectRoot: decodeAbsolutePathSync(root),
        allowUninitialized: true,
      }).pipe(
        Layer.provide(WorkspaceFileWriteLocksLive),
        Layer.provide(
          ConfigProvider.layer(ConfigProvider.fromEnv({ env: { AXM_USER_HOME: `${root}/home` } })),
        ),
      );
      const valid = JSON.stringify({
        owner: "@acme",
        type: "pack",
        name: "review",
        version: "1.0.0",
        dependencies: {},
      });
      const invalid = valid.replace('"1.0.0"', '"unpublished-fixture-value"');
      const malformed = valid.slice(0, -1);
      const parse = vi.spyOn(JSON, "parse");
      probe.schema = PackManifestSchema;
      probe.calls = 0;
      const readBoth = (text: string) =>
        Effect.all(
          [decodeAuthoredPackManifest(text).pipe(Effect.result), decodePackManifestDocument(text)],
          { concurrency: 2 },
        );
      try {
        yield* Effect.gen(function* () {
          const first = yield* workspaceQuery(
            Effect.gen(function* () {
              const [strict, graph] = yield* readBoth(valid);
              if (strict._tag !== "Success" || graph.status !== "decoded")
                return expect.unreachable("Valid Pack");
              expect(strict.success).toBe(graph.manifest);
              expect(Object.isFrozen(strict.success.dependencies)).toBe(true);
              yield* readBoth(valid);
              expect(probe.calls).toBe(1);
              const [invalidEdit, invalidGraph] = yield* readBoth(invalid);
              expect(invalidEdit._tag === "Failure" && invalidEdit.failure).toMatchObject({
                reason: "invalid",
                cause: { _tag: "SchemaError" },
              });
              expect(invalidGraph.status).toBe("schema-invalid");
              expect(JSON.stringify(invalidGraph)).not.toContain("unpublished-fixture-value");
              const [badEdit, badGraph] = yield* readBoth(malformed);
              expect(badEdit._tag === "Failure" && badEdit.failure).toMatchObject({
                reason: "unparsable",
                cause: expect.any(SyntaxError),
              });
              expect(badGraph).toEqual({ status: "malformed" });
              expect(probe.calls).toBe(2);
              return strict.success;
            }),
          );
          const [fresh] = yield* workspaceQuery(readBoth(valid));
          expect(fresh._tag === "Success" && fresh.success).toEqual(first);
          expect(fresh._tag === "Success" && fresh.success).not.toBe(first);
          expect(probe.calls).toBe(3);
          expect(parse.mock.calls.filter(([text]) => text === valid)).toHaveLength(2);
          expect(parse.mock.calls.filter(([text]) => text === invalid)).toHaveLength(1);
          expect(parse.mock.calls.filter(([text]) => text === malformed)).toHaveLength(1);
          const selected = root + "/packs/review/pack.json";
          const other = root + "/packs/other/pack.json";
          const named = (value: string, source: string) =>
            workspaceQuery(decodeAuthoredPackManifest(value, source));
          const retained = yield* named(valid, selected);
          yield* named(valid.replace('"review"', '"other"'), other);
          expect(yield* named(valid, selected)).toBe(retained);
          expect(parse.mock.calls.filter(([text]) => text === valid)).toHaveLength(3);
          const changed = valid.replace('"1.0.0"', '"2.0.0"');
          expect((yield* named(changed, selected)).version).toBe("2.0.0");
          expect(parse.mock.calls.filter(([text]) => text === changed)).toHaveLength(1);
        }).pipe(Effect.provide(state));
      } finally {
        parse.mockRestore();
        probe.schema = undefined;
      }
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
