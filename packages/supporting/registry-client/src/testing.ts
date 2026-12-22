/**
 * @agentxm/registry-client deterministic test ports.
 *
 * Three seams, none of which reaches the network: the Registry endpoint one
 * run targets, an HTTP transport that either records every request and
 * answers from a fixture or refuses outright, and a `file://` Registry whose
 * on-disk layout is the real one — a per-extension `index.json` beside
 * version archives carrying genuine `sha512` integrity. A test that passes
 * over `OfflineHttpClient` is simultaneously evidence that the exercised
 * path never opened a socket. Production source never imports this module.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as nodePath from "node:path";
import { pathToFileURL } from "node:url";

import { strToU8, zipSync } from "fflate";

import * as Deferred from "effect/Deferred";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as Option from "effect/Option";
import {
  decodeRegistryEndpointSync,
  type RegistryEndpoint,
} from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

import { RegistryClientFactory, makeRegistryClientFactory } from "./registry-client-factory.js";
import {
  RegistryContext,
  makeFixedRegistryContext,
  type BoundRegistry,
} from "./registry-context.js";
import {
  RegistryAuthorityContext,
  type RegistryRequestAuthorizationService,
} from "./registry-transport.js";

/** The endpoint fixtures name when the test does not care which Registry it is. */
export const testRegistryUrl = "https://registry.example.test";

/** {@link testRegistryUrl} as the endpoint it names. */
export const testRegistryEndpoint = decodeRegistryEndpointSync(testRegistryUrl);

/** A selection of the Registry at `url`, as the default a run's settings name. */
const boundTestRegistry = (url: string = testRegistryUrl, name = "agentxm"): BoundRegistry => ({
  name,
  endpoint: decodeRegistryEndpointSync(url),
  reason: "built-in",
  settingsPath: Option.none(),
});

/** The Registry one run targets, already selected and also its default. */
export const RegistryContextTest = (url: string = testRegistryUrl): Layer.Layer<RegistryContext> =>
  Layer.succeed(RegistryContext, makeFixedRegistryContext(boundTestRegistry(url)));

/**
 * A request authorization that attaches no credential: every client it
 * authorizes is returned unchanged.
 */
export const passThroughRegistryAuthorization: RegistryRequestAuthorizationService = {
  observedCredential: () => Effect.succeed("unknown" as const),
  currentContext: () =>
    Effect.succeed(new RegistryAuthorityContext({ id: "anonymous-test-authority", generation: 0 })),
  authorize: (_endpoint, client) => client,
};

/**
 * The production `RegistryClientFactory` over one transport, for a fixture
 * that binds the platform itself. Every client it hands out speaks through
 * `transport`, so a refusing transport proves a run reached no Registry. No
 * credential is attached: a fixture that needs one composes it into
 * `transport`.
 */
export const RegistryClientFactoryTest = (
  transport: Layer.Layer<HttpClient.HttpClient>,
): Layer.Layer<RegistryClientFactory, never, FileSystem.FileSystem | Path.Path> =>
  Layer.effect(
    RegistryClientFactory,
    Effect.gen(function* () {
      return yield* makeRegistryClientFactory({
        httpClient: yield* HttpClient.HttpClient,
        fileSystem: yield* FileSystem.FileSystem,
        path: yield* Path.Path,
        authorization: passThroughRegistryAuthorization,
      });
    }),
  ).pipe(Layer.provide(transport));

/** One transport together with the factory over it: what a run that may reach a Registry binds. */
export const RegistryTransportTest = (
  transport: Layer.Layer<HttpClient.HttpClient>,
): Layer.Layer<
  HttpClient.HttpClient | RegistryClientFactory,
  never,
  FileSystem.FileSystem | Path.Path
> => Layer.merge(transport, RegistryClientFactoryTest(transport));

/** One request the recorded transport observed, in the shape a test asserts on. */
export interface ObservedRegistryRequest {
  readonly method: string;
  readonly url: string;
  /** Decoded JSON body, or `undefined` when the request carried none. */
  readonly body: unknown;
  readonly hasAuthorization: boolean;
}

/** The answer a recorded transport returns for one observed request. */
export interface RegistryResponseFixture {
  readonly status?: number;
  readonly body: unknown;
}

export interface RecordedRegistryTransport {
  /** Every request the run issued, in order. */
  readonly requests: ReadonlyArray<ObservedRegistryRequest>;
  readonly httpClient: HttpClient.HttpClient;
  /** The transport, ready to provide. */
  readonly layer: Layer.Layer<HttpClient.HttpClient>;
  /** A `RegistryClientFactory` over this transport. */
  readonly factory: Layer.Layer<RegistryClientFactory, never, FileSystem.FileSystem | Path.Path>;
  /** Resolves as soon as the run issues its first request. */
  readonly firstRequest: Effect.Effect<void>;
}

/**
 * An HTTP transport that records every Registry request and answers it from
 * `respond`. Nothing leaves the process, so the recorded list is the complete
 * account of what the run asked the Registry for — including the fact that a
 * refusal happened before any request at all.
 */
export const makeRecordedRegistryTransport = (
  respond: (request: ObservedRegistryRequest) => RegistryResponseFixture,
): RecordedRegistryTransport => {
  const requests: Array<ObservedRegistryRequest> = [];
  const firstRequest = Deferred.makeUnsafe<void>();
  const httpClient = HttpClient.make((request) =>
    Effect.gen(function* () {
      const observed: ObservedRegistryRequest = {
        method: request.method,
        url: request.url,
        body:
          request.body._tag === "Uint8Array"
            ? JSON.parse(new TextDecoder().decode(request.body.body))
            : undefined,
        hasAuthorization: request.headers["authorization"] !== undefined,
      };
      requests.push(observed);
      yield* Deferred.succeed(firstRequest, undefined);
      const fixture = respond(observed);
      return HttpClientResponse.fromWeb(
        request,
        new Response(JSON.stringify(fixture.body), {
          status: fixture.status ?? 200,
          headers: { "content-type": "application/json" },
        }),
      );
    }),
  );
  const layer = Layer.succeed(HttpClient.HttpClient, httpClient);
  const factory = Layer.effect(
    RegistryClientFactory,
    Effect.gen(function* () {
      return yield* makeRegistryClientFactory({
        httpClient,
        fileSystem: yield* FileSystem.FileSystem,
        path: yield* Path.Path,
        authorization: passThroughRegistryAuthorization,
      });
    }),
  );
  return { requests, httpClient, layer, factory, firstRequest: Deferred.await(firstRequest) };
};

/**
 * A transport that refuses every request with a typed transport error. Compose
 * it when the run under test must not reach the network at all: a passing
 * assertion then carries that claim rather than asserting it separately.
 */
export const OfflineHttpClient: Layer.Layer<HttpClient.HttpClient> = Layer.succeed(
  HttpClient.HttpClient,
  HttpClient.make((request) =>
    Effect.fail(
      new HttpClientError.HttpClientError({
        reason: new HttpClientError.TransportError({
          request,
          cause: new Error("The offline test transport refuses every request."),
          description: "Offline test transport",
        }),
      }),
    ),
  ),
);

/** One published version of a skill, with a body that makes versions observably distinct. */
export interface RegistrySkillVersion {
  readonly version: string;
  readonly body: string;
  /** Further package files, such as a root CHANGELOG.md. */
  readonly files?: Readonly<Record<string, string>>;
  /** Publish-time exclusions retained in the distributed manifest. */
  readonly publishExclude?: ReadonlyArray<string>;
  /** Publication instant; defaults to one older than any minimum release age. */
  readonly published?: string;
  /** A yanked release remains visible but is not selected by a range. */
  readonly yankedAt?: string;
}

export interface RegistrySubagentVersion {
  readonly files?: Readonly<Record<string, string>>;
  readonly version: string;
  readonly body?: string;
  readonly published?: string;
}

interface RegistryRuleVersion {
  readonly version: string;
  readonly body?: string;
  readonly files?: Readonly<Record<string, string>>;
  readonly published?: string;
}

interface RegistryHookVersion {
  readonly version: string;
  readonly files?: Readonly<Record<string, string>>;
  readonly published?: string;
}

/** One published version of an MCP server package. */
interface RegistryMcpVersion {
  readonly version: string;
  readonly files?: Readonly<Record<string, string>>;
  /** A required secret environment input, for credential-lifecycle fixtures. */
  readonly secretInput?: string;
  readonly published?: string;
}

/** One published version of a pack, with the member constraints it declares. */
interface RegistryPackVersion {
  readonly version: string;
  readonly files?: Readonly<Record<string, string>>;
  readonly dependencies: Readonly<Record<string, string>>;
  readonly published?: string;
}

/** One published version of an Open Knowledge Format bundle. */
interface RegistryKnowledgeVersion {
  readonly version: string;
  readonly body: string;
  readonly files?: Readonly<Record<string, string>>;
  readonly description?: string;
  readonly published?: string;
}

export interface FileRegistry {
  /** Absolute Registry root directory. */
  readonly root: string;
  /** `file://` URL, usable as a configured settings source location. */
  readonly url: string;
  /** The endpoint {@link url} names. */
  readonly endpoint: RegistryEndpoint;
  /** The settings `sources` entry that names this Registry. */
  readonly source: {
    readonly name: string;
    readonly type: "registry";
    readonly location: string;
  };
  /**
   * Publishes the complete version list for one skill, replacing any previous
   * index. Call again with more versions to model a later publication.
   */
  readonly writeSkill: (name: string, versions: ReadonlyArray<RegistrySkillVersion>) => void;
  readonly writeSubagent: (name: string, versions: ReadonlyArray<RegistrySubagentVersion>) => void;
  readonly writeRule: (name: string, versions: ReadonlyArray<RegistryRuleVersion>) => void;
  readonly writeHook: (name: string, versions: ReadonlyArray<RegistryHookVersion>) => void;
  readonly writeMcp: (name: string, versions: ReadonlyArray<RegistryMcpVersion>) => void;
  readonly writePack: (name: string, versions: ReadonlyArray<RegistryPackVersion>) => void;
  readonly writeKnowledge: (
    name: string,
    versions: ReadonlyArray<RegistryKnowledgeVersion>,
  ) => void;
  /** Every file the Registry holds, relative to its root, sorted. */
  readonly storedFiles: () => ReadonlyArray<string>;
  readonly cleanup: () => void;
}

/**
 * Publication instant every fixture version carries by default. It predates
 * the deterministic test clock by decades, so a written version is eligible
 * for selection under any configured minimum release age; pass a recent
 * `published` to model a release the age policy still withholds.
 */
export const FIXTURE_PUBLISHED_AT = "1960-01-01T00:00:00Z";

/** The owner handle every fixture extension is published under. */
const FIXTURE_OWNER = "@acme";

// ZIP stores a local-time DOS timestamp and admits only 1980-2099. Building
// the fixed instant from local components keeps the encoded fields identical
// in every timezone; an instant fixed in UTC falls into 1979 west of
// Greenwich, which the format cannot represent.
// eslint-disable-next-line no-restricted-syntax -- ZIP's driver API requires Date; this fixed value never reads the ambient clock.
const ARCHIVE_MTIME = new Date(1980, 0, 2, 0, 0, 0, 0);

const versionParts = (version: string): ReadonlyArray<number> =>
  (version.split("-")[0] ?? version).split(".").map((part) => Number.parseInt(part, 10));

/**
 * A Registry index lists versions newest-first and the resolvers rely on that
 * order; callers may pass versions in any order.
 */
const newestFirst = <T extends { readonly version: string }>(
  entries: ReadonlyArray<T>,
): ReadonlyArray<T> =>
  [...entries].sort((left, right) => {
    const a = versionParts(left.version);
    const b = versionParts(right.version);
    for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
      const difference = (b[index] ?? 0) - (a[index] ?? 0);
      if (difference !== 0) return difference;
    }
    return 0;
  });

const walkFiles = (root: string, directory: string): ReadonlyArray<string> =>
  fs.existsSync(directory)
    ? fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const absolute = nodePath.join(directory, entry.name);
        return entry.isDirectory()
          ? walkFiles(root, absolute)
          : [nodePath.relative(root, absolute).split(nodePath.sep).join("/")];
      })
    : [];

/**
 * A Registry on disk, served over `file://`.
 *
 * The layout is the product's own — `extensions/<owner>/<type>/<name>/index.json`
 * beside `<version>.zip` archives whose recorded integrity is computed from
 * the bytes actually written — so the real resolution path reads it without a
 * double. Pass `root` to place it inside a workspace a test already owns;
 * otherwise it lands in a temporary directory `cleanup` removes.
 */
export const makeFileRegistry = (options: { readonly root?: string } = {}): FileRegistry => {
  const root =
    options.root ?? fs.realpathSync(fs.mkdtempSync(nodePath.join(os.tmpdir(), "axm-registry-")));
  fs.mkdirSync(root, { recursive: true });

  const writeArchive = (
    directory: string,
    version: string,
    entries: Readonly<Record<string, string>>,
  ): Uint8Array => {
    fs.mkdirSync(directory, { recursive: true });
    const archive = zipSync(
      Object.fromEntries(
        Object.entries(entries).map(([relative, content]) => [relative, strToU8(content)]),
      ),
      { mtime: ARCHIVE_MTIME },
    );
    fs.writeFileSync(nodePath.join(directory, `${version}.zip`), archive);
    return archive;
  };

  const integrityOf = (archive: Uint8Array): string =>
    `sha512-${createHash("sha512").update(archive).digest("base64")}`;

  const writeIndex = (
    directory: string,
    type: string,
    name: string,
    versions: ReadonlyArray<Readonly<Record<string, unknown>> & { readonly version: string }>,
  ): void => {
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(
      nodePath.join(directory, "index.json"),
      `${JSON.stringify(
        {
          owner: FIXTURE_OWNER,
          type,
          name,
          publisherBindingId: "hbnd_test",
          archival: null,
          deprecation: null,
          versions: newestFirst(versions),
        },
        null,
        2,
      )}\n`,
    );
  };

  const extensionDir = (segment: string, name: string): string =>
    nodePath.join(root, "extensions", FIXTURE_OWNER, segment, name);

  const writeSkill = (name: string, versions: ReadonlyArray<RegistrySkillVersion>): void => {
    const directory = extensionDir("skills", name);
    writeIndex(
      directory,
      "skill",
      name,
      versions.map(({ version, body, files, published, publishExclude, yankedAt }) => ({
        version,
        published: published ?? FIXTURE_PUBLISHED_AT,
        ...(yankedAt === undefined ? {} : { yankedAt }),
        integrity: integrityOf(
          writeArchive(directory, version, {
            "skill.json": `${JSON.stringify(
              {
                owner: FIXTURE_OWNER,
                type: "skill",
                name,
                version,
                description: `The ${name} skill.`,
                ...(publishExclude === undefined ? {} : { publish: { exclude: publishExclude } }),
              },
              null,
              2,
            )}\n`,
            "src/SKILL.md": `---\nname: "${name}"\ndescription: "The ${name} skill."\n---\n\n# ${name}\n\n${body}\n`,
            ...files,
          }),
        ),
      })),
    );
  };

  const writeDocumentPackage = (
    type: "subagent" | "rule" | "hook",
    name: string,
    versions: ReadonlyArray<{
      readonly version: string;
      readonly published?: string;
      readonly body?: string;
      readonly files?: Readonly<Record<string, string>>;
    }>,
  ): void => {
    const directory = extensionDir(`${type}s`, name);
    writeIndex(
      directory,
      type,
      name,
      versions.map(({ version, published, body, files }) => ({
        version,
        published: published ?? FIXTURE_PUBLISHED_AT,
        integrity: integrityOf(
          writeArchive(directory, version, {
            [`${type}.json`]: JSON.stringify({
              owner: FIXTURE_OWNER,
              type,
              name,
              version,
              description: `The ${name} ${type}.`,
              ...(type === "subagent" ? { core: { instructions: `src/${name}.md` } } : {}),
              ...(type === "hook"
                ? {
                    bindings: {
                      audit: {
                        event: "native",
                        effects: [],
                        coverage: "matched",
                        onFailure: "host",
                      },
                    },
                    implementations: ["claude-code", "codex"].map((protocol) => ({
                      id: protocol,
                      protocol,
                      bindings: [
                        {
                          id: "audit",
                          event: "PreToolUse",
                          handler: { type: "command", runtime: "bash", entrypoint: "src/hook.sh" },
                        },
                      ],
                    })),
                  }
                : {}),
            }),
            ...(type === "subagent"
              ? {
                  [`src/${name}.md`]: `${body ?? "Review."}\n`,
                }
              : type === "rule"
                ? { "src/RULE.md": `Guidance for ${name}: ${body ?? "Review."}\n` }
                : { "src/hook.sh": `#!/usr/bin/env bash\necho "${name}"\n` }),
            ...files,
          }),
        ),
      })),
    );
  };

  const writeMcp = (name: string, versions: ReadonlyArray<RegistryMcpVersion>): void => {
    const directory = extensionDir("mcps", name);
    writeIndex(
      directory,
      "mcp-server",
      name,
      versions.map(({ version, secretInput, files: packageFiles, published }) => ({
        version,
        published: published ?? FIXTURE_PUBLISHED_AT,
        integrity: integrityOf(
          writeArchive(directory, version, {
            "mcp.json": `${JSON.stringify(
              {
                owner: FIXTURE_OWNER,
                type: "mcp-server",
                name,
                version,
                server: {
                  name: `ai.agentxm.spec/${name}`,
                  description: `The ${name} MCP server.`,
                  version,
                  packages: [
                    {
                      registryType: "npm",
                      identifier: `${FIXTURE_OWNER}/${name}`,
                      version,
                      transport: { type: "stdio" },
                      ...(secretInput === undefined
                        ? {}
                        : {
                            environmentVariables: [
                              { name: secretInput, isRequired: true, isSecret: true },
                            ],
                          }),
                    },
                  ],
                },
              },
              null,
              2,
            )}\n`,
            ...packageFiles,
          }),
        ),
      })),
    );
  };

  const writePack = (name: string, versions: ReadonlyArray<RegistryPackVersion>): void => {
    const directory = extensionDir("packs", name);
    writeIndex(
      directory,
      "pack",
      name,
      versions.map(({ version, dependencies, files: packageFiles, published }) => ({
        version,
        published: published ?? FIXTURE_PUBLISHED_AT,
        // The index carries the member constraints the resolver reads; the
        // archive manifest must agree with it, or the accepted identity will
        // not match the realized package.
        dependencies,
        integrity: integrityOf(
          writeArchive(directory, version, {
            "pack.json": `${JSON.stringify(
              {
                owner: FIXTURE_OWNER,
                type: "pack",
                name,
                version,
                description: `The ${name} pack.`,
                dependencies,
              },
              null,
              2,
            )}\n`,
            ...packageFiles,
          }),
        ),
      })),
    );
  };

  const writeKnowledge = (
    name: string,
    versions: ReadonlyArray<RegistryKnowledgeVersion>,
  ): void => {
    const directory = extensionDir("knowledge", name);
    writeIndex(
      directory,
      "knowledge",
      name,
      versions.map(
        ({ version, body, description = `The ${name} knowledge bundle.`, files, published }) => ({
          version,
          published: published ?? FIXTURE_PUBLISHED_AT,
          integrity: integrityOf(
            writeArchive(directory, version, {
              "knowledge.json": `${JSON.stringify(
                {
                  owner: FIXTURE_OWNER,
                  type: "knowledge",
                  name,
                  version,
                  description,
                  format: { name: "okf", version: "0.2" },
                  bundleRoot: "src",
                },
                null,
                2,
              )}\n`,
              "src/index.md": `---\nokf_version: "0.2"\n---\n\n# ${name}\n\n${body}\n`,
              ...files,
            }),
          ),
        }),
      ),
    );
  };

  return {
    root,
    url: pathToFileURL(root).href,
    endpoint: decodeRegistryEndpointSync(pathToFileURL(root).href),
    source: { name: "test", type: "registry", location: pathToFileURL(root).href },
    writeSkill,
    writeSubagent: (name, versions) => writeDocumentPackage("subagent", name, versions),
    writeRule: (name, versions) => writeDocumentPackage("rule", name, versions),
    writeHook: (name, versions) => writeDocumentPackage("hook", name, versions),
    writeMcp,
    writePack,
    writeKnowledge,
    storedFiles: () => [...walkFiles(root, root)].sort(),
    cleanup: () => {
      fs.rmSync(root, { recursive: true, force: true });
    },
  };
};

export { makeRegistryReadPhase } from "./read-phase.js";
