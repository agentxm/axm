/**
 * Unit tests for CredentialStore service.
 */

import { credentialKeyOf } from "./test-helpers.js";
import { describe, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { expect } from "vitest";
import { normalizeHandle } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  CredentialStore,
  CredentialStoreSessionLive,
  type CredentialStoreService,
  type EnvironmentInfo,
  canUsePersistedCredentials,
} from "./credential-store.js";
import { RegistryAccessFailed } from "../authentication/errors.js";
import type { StoredCredentials } from "./schema.js";

describe("CredentialStore", () => {
  describe("CredentialStoreSessionLive (per-origin read memo)", () => {
    const originA = credentialKeyOf("https://registry.agentxm.ai");
    const originB = credentialKeyOf("https://registry.example.test");

    const credentialsFor = (token: string) => ({
      access_token: token,
      refresh_token: `${token}_refresh`,
      expires_at: DateTime.makeUnsafe("2026-03-12T10:30:00Z"),
    });

    const loadFailure = () =>
      new RegistryAccessFailed({ category: "auth", detail: "credential read failed" });

    /**
     * A credential store whose loads are counted and, optionally, redirected to
     * a controlled effect. Backing state is a plain map so the memo — not the
     * store — is what the assertions observe.
     */
    const makeRecordingStore = () => {
      const loadCounts = new Map<string, number>();
      const stored = new Map<string, StoredCredentials>();
      let loadOverride:
        | ((
            registryUrl: string,
          ) => Effect.Effect<Option.Option<StoredCredentials>, RegistryAccessFailed>)
        | undefined;

      const read = (registryUrl: string) =>
        Effect.suspend(() => {
          loadCounts.set(registryUrl, (loadCounts.get(registryUrl) ?? 0) + 1);
          if (loadOverride !== undefined) return loadOverride(registryUrl);
          const found = stored.get(registryUrl);
          return Effect.succeed(found === undefined ? Option.none() : Option.some(found));
        });

      const service: CredentialStoreService = {
        tier: "restricted-file",
        allowsPersistedCredentials: true,
        withRefreshLock: (effect) => effect,
        load: read,
        reload: read,
        save: (registryUrl, handle, credentials) =>
          Effect.sync(() => {
            stored.set(registryUrl, { handle, ...credentials });
          }),
        clear: (registryUrl) =>
          Effect.sync(() => {
            stored.delete(registryUrl);
          }),
      };

      return {
        layer: Layer.provide(CredentialStoreSessionLive, Layer.succeed(CredentialStore, service)),
        loadCount: (registryUrl: string) => loadCounts.get(registryUrl) ?? 0,
        seed: (registryUrl: string, token: string) => {
          stored.set(registryUrl, { handle: normalizeHandle("@alice"), ...credentialsFor(token) });
        },
        overrideLoad: (
          override: (
            registryUrl: string,
          ) => Effect.Effect<Option.Option<StoredCredentials>, RegistryAccessFailed>,
        ) => {
          loadOverride = override;
        },
        restoreLoad: () => {
          loadOverride = undefined;
        },
      };
    };

    const accessToken = (result: Option.Option<StoredCredentials>) =>
      Option.map(result, (credentials) => credentials.access_token);

    it.effect("keeps origins isolated", () => {
      const backing = makeRecordingStore();
      backing.seed(originA, "axm_ses_a");
      backing.seed(originB, "axm_ses_b");
      return Effect.gen(function* () {
        const store = yield* CredentialStore;
        expect(accessToken(yield* store.load(originA))).toEqual(Option.some("axm_ses_a"));
        expect(accessToken(yield* store.load(originB))).toEqual(Option.some("axm_ses_b"));
        expect(backing.loadCount(originA)).toBe(1);
        expect(backing.loadCount(originB)).toBe(1);
      }).pipe(Effect.provide(backing.layer));
    });

    it.effect("never memoizes a failure, for concurrent or later callers", () => {
      const backing = makeRecordingStore();
      return Effect.gen(function* () {
        backing.overrideLoad(() => Effect.fail(loadFailure()));
        const store = yield* CredentialStore;

        const concurrent = yield* Effect.all(
          [
            Effect.exit(store.load(originA)),
            Effect.exit(store.load(originA)),
            Effect.exit(store.load(originA)),
          ],
          { concurrency: "unbounded" },
        );
        expect(concurrent.map((exit) => exit._tag)).toEqual(["Failure", "Failure", "Failure"]);

        // Nothing about the failure is retained: the next read reaches the store.
        backing.restoreLoad();
        backing.seed(originA, "axm_ses_recovered");
        expect(accessToken(yield* store.load(originA))).toEqual(Option.some("axm_ses_recovered"));
      }).pipe(Effect.provide(backing.layer));
    });

    it.effect("invalidates only the saved origin", () => {
      const backing = makeRecordingStore();
      backing.seed(originA, "axm_ses_a");
      backing.seed(originB, "axm_ses_b");
      return Effect.gen(function* () {
        const store = yield* CredentialStore;
        yield* store.load(originA);
        yield* store.load(originB);

        yield* store.save(originA, normalizeHandle("@alice"), credentialsFor("axm_ses_a2"));

        expect(accessToken(yield* store.load(originA))).toEqual(Option.some("axm_ses_a2"));
        expect(accessToken(yield* store.load(originB))).toEqual(Option.some("axm_ses_b"));
        expect(backing.loadCount(originA)).toBe(2);
        expect(backing.loadCount(originB)).toBe(1);
      }).pipe(Effect.provide(backing.layer));
    });

    for (const timing of ["during lookup startup", "after lookup insertion"] as const) {
      it.effect(`save invalidation survives ${timing}`, () => {
        const backing = makeRecordingStore();
        backing.seed(originA, "axm_ses_old");
        backing.seed(originB, "axm_ses_other");
        return Effect.gen(function* () {
          const store = yield* CredentialStore;
          yield* store.load(originB);
          const started = yield* Deferred.make<void>();
          const release = yield* Deferred.make<void>();
          backing.overrideLoad(() =>
            Effect.gen(function* () {
              yield* Deferred.succeed(started, undefined);
              yield* Deferred.await(release);
              return Option.some({
                handle: normalizeHandle("@alice"),
                ...credentialsFor("axm_ses_old"),
              });
            }),
          );
          const reader = yield* Effect.forkChild(store.load(originA));
          yield* Deferred.await(started);
          // Deferred wakes this waiting fiber synchronously from the lookup.
          // Yielding lets Cache.get insert its pending entry before the write.
          if (timing === "after lookup insertion") yield* Effect.yieldNow;
          yield* store.save(originA, normalizeHandle("@alice"), credentialsFor("axm_ses_new"));
          backing.restoreLoad();
          const expected = Option.some("axm_ses_new");
          expect(accessToken(yield* store.load(originA))).toEqual(expected);
          yield* Deferred.succeed(release, undefined);
          expect(accessToken(yield* Fiber.join(reader))).toEqual(Option.some("axm_ses_old"));
          expect(accessToken(yield* store.load(originA))).toEqual(expected);
          expect(backing.loadCount(originA)).toBe(2);
          expect(accessToken(yield* store.load(originB))).toEqual(Option.some("axm_ses_other"));
          expect(backing.loadCount(originB)).toBe(1);
        }).pipe(Effect.provide(backing.layer));
      });
    }

    it.effect("an interrupted read leaves the memo reusable", () => {
      const backing = makeRecordingStore();
      return Effect.gen(function* () {
        const started = yield* Deferred.make<void>();
        const blocked = yield* Deferred.make<void>();
        backing.overrideLoad(() =>
          Effect.gen(function* () {
            yield* Deferred.succeed(started, undefined);
            yield* Deferred.await(blocked);
            return Option.none<StoredCredentials>();
          }),
        );

        const store = yield* CredentialStore;
        const reader = yield* Effect.forkChild(store.load(originA));
        yield* Deferred.await(started);
        yield* Fiber.interrupt(reader);

        // The abandoned read must not be left in the memo for the next caller
        // to await. `blocked` is never opened, so a retained entry would hang.
        backing.restoreLoad();
        backing.seed(originA, "axm_ses_after_interrupt");
        expect(accessToken(yield* store.load(originA))).toEqual(
          Option.some("axm_ses_after_interrupt"),
        );
        expect(backing.loadCount(originA)).toBe(2);
      }).pipe(Effect.provide(backing.layer));
    });
  });

  describe("canUsePersistedCredentials", () => {
    it("disables persisted credentials in CI", () => {
      const ci: EnvironmentInfo = {
        isSSH: false,
        isContainer: false,
        isCI: true,
        isRoot: false,
        isGenericBunExecutable: false,
      };
      expect(canUsePersistedCredentials(ci)).toBe(false);
    });
  });
});
