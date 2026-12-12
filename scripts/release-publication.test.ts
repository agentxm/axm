import { describe, expect, it, vi } from "@effect/vitest";
import { join } from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as FileSystem from "effect/FileSystem";
import * as Clock from "effect/Clock";
import * as Deferred from "effect/Deferred";
import * as Random from "effect/Random";
import * as TestClock from "effect/testing/TestClock";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import {
  contentIntegrity,
  PublicationIntegrityConflict,
  PublicationReadbackTimeout,
  releaseCohortTarballPath,
  ReleaseBoundaryFailed,
  distributeRelease,
  guardPublicationVersion,
  publishImmutable,
  publishImmutableCohort,
  publishImmutableInDependencyOrder,
  SupersededRelease,
  type PublicationStates,
} from "./release-publication.js";
import { prepareFormula } from "./release-formula.js";

const bytes = new TextEncoder().encode("candidate");
const integrity = contentIntegrity(bytes);

describe("release tarball paths", () => {
  it.effect("selects only the exact regular tarball from the cohort directory", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem;
      const directory = yield* fs.makeTempDirectoryScoped({ prefix: "axm-release-cohort-" });
      const expected = join(directory, "axm.sh-1.2.3.tgz");
      const other = join(directory, "axm.sh-1.2.30.tgz");
      yield* fs.writeFileString(other, "other release");
      expect(
        (yield* Effect.flip(releaseCohortTarballPath(directory, "axm.sh-", "1.2.3"))).message,
      ).toContain("Release tarball is missing or not a regular file");
      yield* fs.symlink(other, expected);
      expect(
        (yield* Effect.flip(releaseCohortTarballPath(directory, "axm.sh-", "1.2.3"))).message,
      ).toContain("Release tarball is missing or not a regular file");
      yield* fs.remove(expected);
      yield* fs.writeFileString(expected, "exact release");
      expect(yield* releaseCohortTarballPath(directory, "axm.sh-", "1.2.3")).toBe(expected);
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer)),
  );

  it.effect("rejects an invalid tarball prefix even when the version is valid", () =>
    Effect.gen(function* () {
      expect(
        (yield* Effect.flip(releaseCohortTarballPath("release-npm", "../outside/", "1.2.3")))
          .message,
      ).toContain("Release tarball name must be a basename.");
    }).pipe(Effect.provide(NodeServices.layer)),
  );
});

const boundedObservation = (timeoutMs = 10) => ({
  timeoutMs,
  initialDelayMs: 1,
  maxDelayMs: 1,
});

/** Exercise real Effect schedules and deadlines with the test clock. */
const advance = <A, E, R>(program: Effect.Effect<A, E, R>, milliseconds = 100) =>
  Effect.gen(function* () {
    const fiber = yield* program.pipe(
      Effect.provideService(Random.Random, { nextIntUnsafe: () => 0, nextDoubleUnsafe: () => 0.5 }),
      Effect.forkChild,
    );
    yield* TestClock.adjust(milliseconds);
    return yield* Fiber.join(fiber);
  });

describe("immutable release publication", () => {
  it.effect("publishes an absent output once and reuses verified bytes on a rerun", () =>
    Effect.gen(function* () {
      let stored: string | null = null;
      const write = vi.fn(() => {
        stored = integrity;
      });
      const publication = {
        name: "candidate",
        integrity,
        read: Effect.sync(() => stored),
        publish: Effect.sync(write),
      };
      expect(yield* publishImmutable(publication)).toBe("published");
      expect(yield* publishImmutable(publication)).toBe("reused");
      expect(write).toHaveBeenCalledOnce();
    }),
  );

  it.effect("rejects different content without overwriting it", () =>
    Effect.gen(function* () {
      const write = vi.fn();
      const failure = yield* Effect.flip(
        publishImmutable({
          name: "candidate",
          integrity,
          read: Effect.succeed("different"),
          publish: Effect.sync(write),
        }),
      );
      expect(failure).toBeInstanceOf(PublicationIntegrityConflict);
      expect(write).not.toHaveBeenCalled();
    }),
  );

  it.effect("preserves an existence failure without mutation", () =>
    Effect.gen(function* () {
      const write = vi.fn();
      const failure = new Error("authorization");
      expect(
        yield* Effect.flip(
          publishImmutable({
            name: "candidate",
            integrity,
            read: Effect.fail(failure),
            publish: Effect.sync(write),
          }),
        ),
      ).toBe(failure);
      expect(write).not.toHaveBeenCalled();
    }),
  );

  it.effect.each(["preflight", "readback"] as const)(
    "preserves the shared %s deadline when the wall clock regresses",
    (phase) =>
      Effect.gen(function* () {
        // Move wall readings independently of the test scheduler's pending sleeps.
        const clock = yield* Clock.Clock;
        let wall = 10_000;
        const now = () => wall;
        const started = yield* Deferred.make<void>();
        let submitted = false;
        const fiber = yield* Effect.forkChild(
          Effect.flip(
            publishImmutable({
              name: "candidate",
              integrity,
              read: Effect.gen(function* () {
                if (!submitted && phase === "readback") return null;
                yield* Deferred.succeed(started, undefined);
                return yield* Effect.never;
              }),
              publish: Effect.sync(() => {
                submitted = true;
              }),
              observation: { timeoutMs: 100, preflightTimeoutMs: 100 },
            }),
          ).pipe(
            Effect.provideService(Clock.Clock, {
              ...clock,
              currentTimeMillisUnsafe: now,
              currentTimeMillis: Effect.sync(now),
            }),
          ),
        );
        yield* Deferred.await(started);
        wall = 0;
        yield* TestClock.adjust(100);
        expect(yield* Fiber.join(fiber)).toMatchObject({
          _tag: "PublicationReadbackTimeout",
          attempts: 1,
          phase,
          deadlineMs: 100,
          elapsedMs: 100,
        });
        expect(submitted).toBe(phase === "readback");
      }),
  );

  it.effect("does not treat an unverified write as complete", () =>
    Effect.gen(function* () {
      const failure = yield* advance(
        Effect.flip(
          publishImmutable({
            name: "candidate",
            integrity,
            read: Effect.succeed(null),
            publish: Effect.void,
            observation: boundedObservation(1),
          }),
        ),
      );
      expect(failure).toBeInstanceOf(PublicationReadbackTimeout);
    }),
  );

  it.effect("confirms delayed visibility after an ambiguous submission without replaying it", () =>
    Effect.gen(function* () {
      let reads = 0;
      const write = vi.fn();
      const result = yield* advance(
        publishImmutable({
          name: "candidate",
          integrity,
          read: Effect.sync(() => (++reads < 4 ? null : integrity)),
          publish: Effect.sync(write).pipe(
            Effect.andThen(
              Effect.fail(new ReleaseBoundaryFailed({ cause: new Error("connection lost") })),
            ),
          ),
          observation: boundedObservation(),
        }),
      );
      expect(result).toBe("published");
      expect(write).toHaveBeenCalledOnce();
    }),
  );

  it.effect("rejects a cohort conflict before any write", () =>
    Effect.gen(function* () {
      const write = vi.fn();
      const publish = Effect.sync(write);
      expect(
        yield* Effect.flip(
          publishImmutableCohort([
            { name: "missing", integrity, read: Effect.succeed(null), publish },
            { name: "conflict", integrity, read: Effect.succeed("different"), publish },
          ]),
        ),
      ).toMatchObject({ _tag: "PublicationIntegrityConflict", publication: "conflict" });
      expect(write).not.toHaveBeenCalled();
    }),
  );
});

describe("dependency-ordered immutable publication", () => {
  it.effect("waits for dependency visibility before publishing its consumer", () =>
    Effect.gen(function* () {
      const events: string[] = [];
      const stored = new Set<string>();
      let dependencyReads = 0;
      const publications = ["dependency", "consumer"].map((name) => ({
        name,
        integrity,
        read: Effect.sync(() => {
          if (!stored.has(name)) return null;
          if (name === "dependency" && ++dependencyReads < 3) return null;
          events.push(`confirmed:${name}`);
          return integrity;
        }),
        publish: Effect.sync(() => {
          events.push(`published:${name}`);
          stored.add(name);
        }),
      }));
      const results = yield* advance(
        publishImmutableInDependencyOrder(publications, boundedObservation(20)),
      );
      expect(results.every(({ outcome }) => outcome === "published")).toBe(true);
      expect(events).toEqual([
        "published:dependency",
        "confirmed:dependency",
        "published:consumer",
        "confirmed:consumer",
      ]);
    }),
  );

  it.effect("stops before the consumer when its dependency cannot be published", () =>
    Effect.gen(function* () {
      const writes: string[] = [];
      const failure = yield* advance(
        Effect.flip(
          publishImmutableInDependencyOrder(
            ["dependency", "consumer"].map((name) => ({
              name,
              integrity,
              read: Effect.succeed(null),
              publish: Effect.sync(() => {
                writes.push(name);
              }).pipe(
                Effect.andThen(
                  Effect.fail(new ReleaseBoundaryFailed({ cause: new Error("ENEEDAUTH") })),
                ),
              ),
            })),
            boundedObservation(3),
          ),
        ),
      );
      expect(writes).toEqual(["dependency"]);
      expect(failure).toMatchObject({ _tag: "PublicationUnconfirmed", publication: "dependency" });
    }),
  );

  it.effect("detects conflicting consumer bytes before publishing a missing dependency", () =>
    Effect.gen(function* () {
      const write = vi.fn();
      const publish = Effect.sync(write);
      const failure = yield* Effect.flip(
        publishImmutableInDependencyOrder([
          { name: "dependency", integrity, read: Effect.succeed(null), publish },
          { name: "consumer", integrity, read: Effect.succeed("different"), publish },
        ]),
      );
      expect(write).not.toHaveBeenCalled();
      expect(failure).toMatchObject({
        _tag: "PublicationIntegrityConflict",
        publication: "consumer",
      });
    }),
  );
});

describe("distribution ordering and recovery", () => {
  it.effect("records a failed boundary and permits a rerun to reuse prior outputs", () =>
    Effect.gen(function* () {
      const failed = "npm";
      const completed = new Set<string>();
      const writes: string[] = [];
      const records: PublicationStates[] = [];
      let failure = true;
      const boundaries = (["artifacts", "distribution", "npm", "tap"] as const).map((name) => ({
        name,
        publish: () =>
          Effect.gen(function* () {
            if (name === failed && failure)
              return yield* new ReleaseBoundaryFailed({ cause: new Error("publisher failed") });
            if (!completed.has(name)) {
              writes.push(name);
              completed.add(name);
            }
          }),
      }));
      const firstFailure = yield* Effect.flip(
        distributeRelease(Effect.void, boundaries, (state) =>
          Effect.sync(() => {
            records.push(state);
          }),
        ),
      );
      expect(firstFailure).toBeInstanceOf(ReleaseBoundaryFailed);
      expect(firstFailure).toHaveProperty("message", "publisher failed");
      expect(records.at(-1)?.[failed]).toBe("failed");
      failure = false;
      const outcome = yield* distributeRelease(Effect.void, boundaries, (state) =>
        Effect.sync(() => {
          records.push(state);
        }),
      );
      expect(outcome).toBe("distributed");
      expect(writes).toEqual(["artifacts", "distribution", "npm", "tap"]);
      expect(records.at(-1)).toEqual({
        artifacts: "succeeded",
        distribution: "succeeded",
        npm: "succeeded",
        tap: "succeeded",
      });
    }),
  );
  it.effect("stops a superseded candidate before any historical publication repair", () =>
    Effect.gen(function* () {
      const publish = vi.fn(() => Effect.void);
      const outcome = yield* distributeRelease(
        Effect.fail(new SupersededRelease("1.2.3", "1.2.4", "npm")),
        [{ name: "artifacts", publish }],
        () => Effect.void,
      );
      expect(outcome).toBe("superseded");
      expect(publish).not.toHaveBeenCalled();
    }),
  );
  it("guards an older candidate at the write boundary", () => {
    expect(() => guardPublicationVersion("1.2.3", "1.3.0", "npm")).toThrow(SupersededRelease);
    expect(() => guardPublicationVersion("1.3.0", "1.2.3", "npm")).not.toThrow();
    expect(() => guardPublicationVersion("1.3.0", "1.3.0", "npm")).not.toThrow();
  });
});

const assets = ["axm-darwin-arm64", "axm-darwin-x64", "axm-linux-arm64", "axm-linux-x64"];
const hashes = new Map(assets.map((name) => [name, "a".repeat(64)]));
const formula = (version: string) =>
  `class Axm < Formula\n  version "${version}"\n${assets.map((name) => `  url "https://releases.axm.sh/cli-v${version}/${name}"\n  sha256 "${"a".repeat(64)}"`).join("\n")}\nend\n`;

describe("Homebrew formula identity", () => {
  it("updates all four immutable URLs with their checksums", () => {
    expect(prepareFormula(formula("1.2.2"), "1.2.3", hashes).content).toBe(formula("1.2.3"));
  });
  it("rejects equal-version wrong bytes", () => {
    const changed = new Map(hashes).set("axm-linux-x64", "b".repeat(64));
    expect(() => prepareFormula(formula("1.2.3"), "1.2.3", changed)).toThrow("integrity conflict");
  });
  it("rejects equal-version wrong artifact coordinates", () => {
    expect(() =>
      prepareFormula(formula("1.2.3").replace("releases.axm.sh", "other.example"), "1.2.3", hashes),
    ).toThrow("integrity conflict");
  });
  it("retains a newer formula", () => {
    expect(() => prepareFormula(formula("1.3.0"), "1.2.3", hashes)).toThrow(SupersededRelease);
  });
});
