/**
 * What one locked credential operation preserves when the restricted credential
 * file changes around a native keychain call.
 *
 * The keychain is replaced only at its declared loader seam, so these cases do
 * not establish OS keychain packaging. The restricted file is real.
 */

import * as nodeFs from "node:fs";
import { describe, expect, it } from "@effect/vitest";
import * as NodePath from "@effect/platform-node/NodePath";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as ConfigProvider from "effect/ConfigProvider";
import * as DateTime from "effect/DateTime";
import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Fiber from "effect/Fiber";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as PlatformError from "effect/PlatformError";
import * as Schema from "effect/Schema";
import { normalizeHandle } from "@agentxm/extension-model/unstable/extensions/handle";
import {
  CredentialStore,
  CredentialStoreLive,
  KeyringEntryLoader,
  KeyringUnavailable,
  type CredentialStoreService,
} from "./credential-store.js";
import { CredentialFileSchema } from "./schema.js";
import { credentialFileFixture, credentialKeyOf } from "./test-helpers.js";

const registry = credentialKeyOf("https://registry.example.test");
const otherRegistry = credentialKeyOf("https://other.example.test");
const foreignRegistry = credentialKeyOf("https://foreign.example.test");
const handle = normalizeHandle("@alice");
const previousHandle = normalizeHandle("@carol");
const credentials = {
  access_token: "fixture-access",
  refresh_token: "fixture-refresh",
  expires_at: DateTime.makeUnsafe("2030-01-01T00:00:00Z"),
};

const account = (token: string, active: boolean) => ({
  access_token: `${token}-access`,
  refresh_token: `${token}-refresh`,
  expires_at: "2030-01-01T00:00:00.000Z",
  active,
});
const credentialText = (registries: Record<string, unknown>) =>
  JSON.stringify({ version: 1, registries }, null, 2);
/** Another Registry plus a previous account of the Registry under test. */
const withRegistry = credentialText({
  [otherRegistry]: { accounts: { "@bob": account("other", true) } },
  [registry]: { accounts: { "@carol": account("previous", true) } },
});
const keychainValue = JSON.stringify({
  version: 1,
  registries: { [registry]: { accounts: { "@carol": account("keychain", true) } } },
});

const decodeCredentialText = Schema.decodeUnknownSync(Schema.fromJsonString(CredentialFileSchema));
const decodeLooseCredentialText = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({
      version: Schema.Literal(1),
      registries: Schema.Record(Schema.String, Schema.Unknown),
    }),
  ),
);

interface NativeBehavior {
  readonly getPassword: () => string | null;
  readonly setPassword: (value: string) => void;
  readonly deletePassword: () => void;
}
type EntryConstructor = new (
  service: string,
  account: string,
) => {
  readonly getPassword: () => string | null;
  readonly setPassword: (password: string) => void;
  readonly deletePassword: () => void;
};
type Loader = Effect.Effect<EntryConstructor, KeyringUnavailable>;

const nativeEntry = (behavior: NativeBehavior): EntryConstructor =>
  class Entry {
    constructor(
      readonly service: string,
      readonly account: string,
    ) {}
    getPassword() {
      return behavior.getPassword();
    }
    setPassword(value: string) {
      behavior.setPassword(value);
    }
    deletePassword() {
      behavior.deletePassword();
    }
  };

const keychainFails = () => {
  throw new Error("fixture-native-failure");
};
const moduleLoadFailed = () => new KeyringUnavailable({ reason: "module-load-failed" });

const notFound = (path: string) =>
  PlatformError.systemError({
    _tag: "NotFound",
    module: "FileSystem",
    method: "access",
    pathOrDescriptor: path,
  });

/**
 * A real credential home. The restricted tier comes from an SSH session; the
 * keychain tier from a host that reports no container markers and no SSH or CI
 * variables.
 */
const storeFixture = (options: {
  readonly tier: "restricted-file" | "keychain";
  readonly loader?: Loader;
}) =>
  Effect.gen(function* () {
    const fixture = yield* credentialFileFixture;
    yield* fixture.fs.writeFileString(fixture.file, withRegistry);
    yield* fixture.fs.chmod(fixture.file, 0o600);
    const fileSystem =
      options.tier === "keychain"
        ? FileSystem.make({
            ...fixture.fs,
            access: (path, accessOptions) =>
              path === "/.dockerenv" || path === "/.containerenv"
                ? Effect.fail(notFound(path))
                : fixture.fs.access(path, accessOptions),
          })
        : fixture.fs;
    const environment: Record<string, string> =
      options.tier === "keychain"
        ? { AXM_USER_HOME: fixture.home }
        : { AXM_USER_HOME: fixture.home, SSH_TTY: "/dev/ttys000" };
    const layer = Layer.fresh(CredentialStoreLive).pipe(
      Layer.provide(
        Layer.mergeAll(
          Layer.succeed(FileSystem.FileSystem, fileSystem),
          NodePath.layer,
          ConfigProvider.layer(ConfigProvider.fromEnvRecord(environment)),
          Layer.succeed(KeyringEntryLoader, options.loader ?? Effect.fail(moduleLoadFailed())),
        ),
      ),
    );
    const run = <A, E>(operation: (store: CredentialStoreService) => Effect.Effect<A, E>) =>
      Effect.exit(
        Effect.gen(function* () {
          return yield* operation(yield* CredentialStore);
        }).pipe(Effect.provide(layer)),
      ).pipe(Effect.map((exit) => ({ exit })));
    return { ...fixture, run };
  });

const save = (store: CredentialStoreService) => store.save(registry, handle, credentials);
const clear = (store: CredentialStoreService) => store.clear(registry);

/** Rewrite credentials.json synchronously, as another process would inside a native call. */
const addForeignRegistry = (file: string) => {
  const current = nodeFs.existsSync(file)
    ? decodeLooseCredentialText(nodeFs.readFileSync(file, "utf8"))
    : { version: 1, registries: {} };
  nodeFs.writeFileSync(
    file,
    credentialText({
      ...current.registries,
      [foreignRegistry]: { accounts: { "@dana": account("foreign", true) } },
    }),
    { mode: 0o600 },
  );
};

const found = () => keychainValue;
const succeeds = () => undefined;

const readCredentialText = (file: string) => nodeFs.readFileSync(file, "utf8");

describe("credential operations preserve committed credentials", () => {
  it.live("keeps every other Registry's decoded value through a restricted save", () =>
    Effect.gen(function* () {
      const fixture = yield* storeFixture({ tier: "restricted-file" });
      const before = decodeCredentialText(withRegistry);
      const observed = yield* fixture.run(save);
      expect(Exit.isSuccess(observed.exit)).toBe(true);
      const after = decodeCredentialText(readCredentialText(fixture.file));
      expect(after.registries[otherRegistry]).toEqual(before.registries[otherRegistry]);
      expect(after.registries[registry]?.accounts).toEqual({
        [previousHandle]: {
          ...before.registries[registry]?.accounts[previousHandle],
          active: false,
        },
        [handle]: { ...credentials, active: true },
      });
    }).pipe(Effect.provide(NodeServices.layer)),
  );

  describe("reads after a native keychain call see the file as it is then", () => {
    it.live("reports the failed keychain write and leaves concurrent file updates intact", () =>
      Effect.gen(function* () {
        let file = "";
        const fixture = yield* storeFixture({
          tier: "keychain",
          loader: Effect.succeed(
            nativeEntry({
              getPassword: found,
              setPassword: () => {
                addForeignRegistry(file);
                keychainFails();
              },
              deletePassword: succeeds,
            }),
          ),
        });
        file = fixture.file;
        const observed = yield* fixture.run(save);
        expect(Exit.isFailure(observed.exit)).toBe(true);
        expect(
          Object.keys(decodeCredentialText(readCredentialText(file)).registries).sort(),
        ).toEqual([foreignRegistry, otherRegistry, registry].sort());
      }).pipe(Effect.provide(NodeServices.layer)),
    );

    it.live("keeps a Registry written while the keychain entry was deleted", () =>
      Effect.gen(function* () {
        let file = "";
        const fixture = yield* storeFixture({
          tier: "keychain",
          loader: Effect.succeed(
            nativeEntry({
              getPassword: found,
              setPassword: succeeds,
              deletePassword: () => addForeignRegistry(file),
            }),
          ),
        });
        file = fixture.file;
        const observed = yield* fixture.run(clear);
        expect(Exit.isSuccess(observed.exit)).toBe(true);
        expect(
          Object.keys(decodeCredentialText(readCredentialText(file)).registries).sort(),
        ).toEqual([foreignRegistry, otherRegistry].sort());
      }).pipe(Effect.provide(NodeServices.layer)),
    );

    it.live("writes nothing when interrupted during the keychain module load", () =>
      Effect.gen(function* () {
        const started = yield* Deferred.make<void>();
        let loads = 0;
        let keychainWrites = 0;
        const Entry = nativeEntry({
          getPassword: found,
          setPassword: () => {
            keychainWrites += 1;
          },
          deletePassword: succeeds,
        });
        const fixture = yield* storeFixture({
          tier: "keychain",
          loader: Effect.suspend(() => {
            loads += 1;
            return loads === 1
              ? Effect.succeed(Entry)
              : Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never));
          }),
        });
        const fiber = yield* Effect.forkChild(fixture.run(save));
        yield* Deferred.await(started);
        yield* Fiber.interrupt(fiber);
        expect(keychainWrites).toBe(0);
        expect(readCredentialText(fixture.file)).toBe(withRegistry);
      }).pipe(Effect.provide(NodeServices.layer)),
    );

    it.live("keeps a Registry written during a failed write-side module load", () =>
      Effect.gen(function* () {
        let file = "";
        let loads = 0;
        const fixture = yield* storeFixture({
          tier: "keychain",
          loader: Effect.suspend(() => {
            loads += 1;
            if (loads > 1) addForeignRegistry(file);
            return Effect.fail(moduleLoadFailed());
          }),
        });
        file = fixture.file;
        const observed = yield* fixture.run(save);
        expect(Exit.isSuccess(observed.exit)).toBe(true);
        expect(loads).toBe(2);
        expect(
          Object.keys(decodeCredentialText(readCredentialText(file)).registries).sort(),
        ).toEqual([foreignRegistry, otherRegistry, registry].sort());
      }).pipe(Effect.provide(NodeServices.layer)),
    );
  });
});
