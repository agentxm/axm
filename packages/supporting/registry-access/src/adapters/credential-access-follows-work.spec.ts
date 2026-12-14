import { describe, expect, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import { defineSpecification } from "@agentxm/specification-metadata";
import { decodeHttpRegistryEndpointSync } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";
import { RegistryRequestAuthorization } from "@agentxm/registry-client";
import { RegistryContextTest } from "@agentxm/registry-client/testing";
import { TokenExchangeTest } from "../authentication/auth-client.js";
import { CredentialStore, CredentialStoreTest } from "../credentials/credential-store.js";
import { SessionRefresherLive } from "../credentials/session-refresh.js";
import { WorkloadCredentialsTest } from "../credentials/workload-credentials.js";
import { RegistryRequestAuthorizationLive } from "./request-authorization.js";

export const specification = defineSpecification({
  requirement: "cli/credentials/access-follows-work",
  title: "Only Registry work and authentication require credentials",
  statement:
    "AXM shall leave stored sessions and workload exchange untouched during local operations, release checks and recovery suggestions, using only the credential evidence already obtained for the relevant Registry when offering sign-in guidance.",
  class: "functional",
  role: "experience",
  goals: ["machine-automation", "actionable-diagnostics"],
  boundary: "memory",
  boundaryRationale:
    "The live authorization service observes per-origin evidence over a recording credential store. Compiled commands bind separate evidence for local operations.",
  methods: ["example"],
  derivedFrom: ["cli/reads-carry-the-invocations-credential"],
  supersedes: [],
  assumptions: [],
  openQuestions: [],
});

describe("Credential evidence", () => {
  it.effect(
    "distinguishes an unobserved Registry, an anonymous read and a credentialed read without a new lookup",
    () => {
      const reads: string[] = [];
      const registry = "https://registry.example.test";
      const endpoint = decodeHttpRegistryEndpointSync(registry);
      const other = decodeHttpRegistryEndpointSync("https://other.example.test");
      const store = Layer.effect(
        CredentialStore,
        Effect.map(CredentialStore, (service) => ({
          ...service,
          load: (key: Parameters<typeof service.load>[0]) =>
            Effect.sync(() => {
              reads.push(key);
              return Option.none();
            }),
        })),
      ).pipe(Layer.provide(CredentialStoreTest()));
      const layer = RegistryRequestAuthorizationLive.pipe(
        Layer.provide(
          Layer.mergeAll(
            store,
            RegistryContextTest(registry),
            WorkloadCredentialsTest({ tokenFor: () => Effect.die("Unexpected workload exchange") }),
            Layer.provide(SessionRefresherLive, Layer.merge(store, TokenExchangeTest())),
          ),
        ),
      );
      return Effect.gen(function* () {
        const authorization = yield* RegistryRequestAuthorization;
        expect(yield* authorization.observedCredential(endpoint)).toBe("unknown");
        expect(reads).toHaveLength(0);
        yield* authorization.currentContext(endpoint);
        expect(yield* authorization.observedCredential(endpoint)).toBe("absent");
        expect(yield* authorization.observedCredential(other)).toBe("unknown");
        expect(reads).toHaveLength(1);
        yield* authorization
          .currentContext(endpoint)
          .pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromEnvRecord({ AXM_TOKEN: "controlled-token" }),
            ),
          );
        expect(yield* authorization.observedCredential(endpoint)).toBe("present");
        expect(reads).toHaveLength(1);
      }).pipe(
        Effect.provide(layer),
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord({})),
      );
    },
  );
});
