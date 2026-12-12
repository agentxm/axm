/**
 * Unit tests for the auth logout command handler.
 */

import { RegistryContextTest } from "@agentxm/registry-client/testing";
import { describe, expect, it } from "@effect/vitest";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import {
  CredentialStoreTest,
  DeviceLoginInteractionTest,
  TokenExchangeTest,
} from "@agentxm/registry-access/testing";
import { RegistryRequestFailed } from "@agentxm/registry-client";
import { normalizeHandle } from "@agentxm/extension-model/unstable/extensions";
import { makeTestScreen } from "../../test-support/test-screen.js";
import { TestFlagsLayer } from "../../cli-flags/index.js";
import { AuthLoginPresenterLive } from "../../auth-login-presenter.js";
import { expectRecord, property } from "../../test-support/test-helpers.js";
import { handleLogout } from "./logout.js";

const REGISTRY_URL = "https://registry.agentxm.ai";
const ALICE = normalizeHandle("@alice");

/** A signed-in session whose remote revocation the Registry refuses. */
const makeLayers = () => {
  const renderer = makeTestScreen({ machine: true });
  const rendererLayer = renderer.layer;
  const rendererState = renderer.state;

  const credStoreLayer = CredentialStoreTest({
    initialData: {
      version: 1,
      registries: {
        [REGISTRY_URL]: {
          accounts: {
            [ALICE]: {
              access_token: "axm_ses_existing",
              refresh_token: "axm_ref_existing",
              expires_at: DateTime.makeUnsafe("2099-01-01T00:00:00Z"),
              active: true,
            },
          },
        },
      },
    },
  });

  const tokenExchangeLayer = TokenExchangeTest({
    revokeToken: () =>
      Effect.fail(
        new RegistryRequestFailed({
          category: "internal",
          detail: "Revoke failed",
        }),
      ),
  });

  const registryUrlLayer = RegistryContextTest(REGISTRY_URL);
  const interactionLayer = DeviceLoginInteractionTest().layer;

  const FullLayer = Layer.mergeAll(
    rendererLayer,
    TestFlagsLayer(),
    credStoreLayer,
    tokenExchangeLayer,
    Layer.provide(AuthLoginPresenterLive, Layer.mergeAll(rendererLayer, interactionLayer)),
    interactionLayer,
    registryUrlLayer,
  );
  const provide = Effect.provide(FullLayer);

  return { provide, rendererState };
};

describe("auth logout handler", () => {
  // A failed remote revoke leaves a live token until it expires; automation
  // must not read that outcome as a clean sign-out.
  it.effect("reports a local-only sign-out when remote revocation fails", () => {
    const { provide, rendererState } = makeLayers();
    return provide(
      Effect.gen(function* () {
        yield* handleLogout();
        const result = expectRecord(property(expectRecord(rendererState.results[0]), "result"));
        expect(result).toMatchObject({ status: "logged-out-local-only" });
      }),
    );
  });
});
