import { WorkspaceOperationsLive } from "./read-view.js";
import { expect, it } from "@effect/vitest";
import { RegistryClientFactory } from "@agentxm/registry-client";
import { RegistryClientFactoryTest, testRegistryEndpoint } from "@agentxm/registry-client/testing";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { makeWorkspaceObservationPrerequisite } from "./read-phase.js";
import { NativePlatformTest } from "../../locations/testing.js";
import { WorkspaceReadTest, handle, extensionName } from "../testing.js";
import { createDefaultSettings } from "../desired/settings/settings.js";
import { LOCKFILE_VERSION } from "../desired/lockfile/schema.js";
import { WorkspaceDocuments, batchableWorkspaceDocuments } from "./documents.js";
import { PackManifests } from "./pack-manifests.js";
import {
  prepareWorkspaceRead,
  workspaceQuery,
  verifyWorkspaceRead,
} from "./workspace-operations.js";

it.effect(
  "shares registry metadata within a workspace view, across its prerequisites, and invalidates it before writing",
  () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const root = yield* fs.makeTempDirectoryScoped();
      let version = "1.0.0";
      let requests = 0;
      const observedAt = "2026-11-13T12:00:00Z";
      const http = HttpClient.make((request) =>
        Effect.sync(() => {
          requests++;
          return HttpClientResponse.fromWeb(
            request,
            Response.json({
              schemaVersion: 2,
              purpose: "select",
              selectionPolicyVersion: "1",
              observedAt,
              results: [
                {
                  key: "0",
                  outcome: "metadata",
                  page: {
                    publisherBindingId: "hbnd_test",
                    visibility: "public",
                    archival: null,
                    deprecation: null,
                    revision: "a".repeat(64),
                    observedAt,
                    validUntil: "2026-11-13T12:00:30Z",
                    versions: [{ version, published: observedAt, integrity: "sha512-test" }],
                    continuation: null,
                  },
                },
              ],
            }),
          );
        }),
      );
      const documents = batchableWorkspaceDocuments({
        settings: () => Effect.succeed(createDefaultSettings()),
        acceptedResolutions: Effect.succeed({ lockfileVersion: LOCKFILE_VERSION, skills: {} }),
        acceptedResolutionState: Effect.succeed("missing"),
        writeSettings: () => Effect.void,
        commitAcceptedResolutions: () => Effect.die("This scenario only writes settings"),
      });
      const layer = WorkspaceOperationsLive.pipe(
        Layer.provideMerge(WorkspaceReadTest({ baseDir: root })),
        Layer.provide(Layer.succeed(WorkspaceDocuments, documents)),
        Layer.provide(
          Layer.succeed(PackManifests, {
            locate: () => {
              throw new Error("No Packs in this fixture");
            },
          }),
        ),
        Layer.provideMerge(RegistryClientFactoryTest(Layer.succeed(HttpClient.HttpClient, http))),
      );
      yield* Effect.gen(function* () {
        const factory = yield* RegistryClientFactory;
        const client = yield* factory.forEndpoint(testRegistryEndpoint);
        const read = client
          .getExtensionIndex({
            owner: handle("@acme"),
            type: "skill",
            name: extensionName("shared"),
          })
          .pipe(Effect.map((index) => Option.map(index, (value) => value.versions[0]?.version)));
        yield* prepareWorkspaceRead(
          Effect.gen(function* () {
            expect(yield* read).toEqual(Option.some("1.0.0"));
            version = "2.0.0";
            expect(yield* workspaceQuery(read)).toEqual(Option.some("1.0.0"));
            expect(requests).toBe(1);
            expect(yield* verifyWorkspaceRead(read)).toEqual(Option.some("2.0.0"));
            expect(requests).toBe(2);
            // Independent verification retires the parent provider observation, too.
            expect(yield* Effect.flip(read)).toMatchObject({ category: "conflict" });
            expect(requests).toBe(2);
            yield* documents.writeSettings(createDefaultSettings());
            expect(yield* read.pipe(Effect.flip)).toMatchObject({ category: "conflict" });
            expect(yield* prepareWorkspaceRead(read, "documents")).toEqual(Option.some("2.0.0"));
            expect(requests).toBe(3);
          }),
          "documents",
        );
        expect(yield* prepareWorkspaceRead(read, "documents")).toEqual(Option.some("2.0.0"));
        expect(requests).toBe(4);
        yield* workspaceQuery(
          Effect.gen(function* () {
            expect(yield* read).toEqual(Option.some("2.0.0"));
            expect(requests).toBe(5);
            version = "3.0.0";
            const acquire = Effect.flatMap(FileSystem.FileSystem, (selected) =>
              selected.writeFileString(`${root}/prepared`, "ready"),
            );
            const prerequisite = makeWorkspaceObservationPrerequisite<
              void,
              Effect.Error<typeof acquire>
            >();
            // The operation's own prerequisite reopens workspace reads and keeps its metadata.
            yield* prerequisite(root, acquire, () => read);
            expect(yield* read).toEqual(Option.some("2.0.0"));
            expect(requests).toBe(5);
            // Any other write still ends the metadata the operation holds.
            yield* Effect.flatMap(FileSystem.FileSystem, (selected) =>
              selected.writeFileString(`${root}/changed`, "changed"),
            );
            expect(yield* read.pipe(Effect.flip)).toMatchObject({ category: "conflict" });
            expect(requests).toBe(5);
            // A prerequisite that finds the metadata ended begins the next generation.
            yield* prerequisite(root, acquire, () => Effect.void);
            expect(yield* read).toEqual(Option.some("3.0.0"));
            expect(requests).toBe(6);
            // A prerequisite that fails ends the metadata it held, as its write would have.
            const failing = makeWorkspaceObservationPrerequisite<void, string>();
            expect(
              yield* Effect.flip(failing(root, Effect.fail("unavailable"), () => Effect.void)),
            ).toBe("unavailable");
            expect(yield* read.pipe(Effect.flip)).toMatchObject({ category: "conflict" });
            expect(requests).toBe(6);
          }),
        );
      }).pipe(Effect.provide(layer));
    }).pipe(Effect.scoped, Effect.provide(NativePlatformTest)),
);
