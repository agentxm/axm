/**
 * The authenticated identity of the selected Registry.
 *
 * Reading it needs only two things: a credential to present, and the
 * Registry's answer. Keeping a session alive is not one of them — the auth
 * middleware renews a stored session on the way out, so an identity read that
 * arrives here holds whatever credential the invocation actually has.
 *
 * @experimental This API is unstable and may change without notice.
 */

import type * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { RegistryRequestAuthorization } from "@agentxm/registry-client";
import type { HttpRegistryEndpoint } from "@agentxm/extension-model/unstable/extensions/registry-endpoint";

import type { Handle } from "@agentxm/extension-model/unstable/extensions/handle";

import { AuthClient } from "./auth-client.js";
import type { TokenPermissions } from "./tokens/permissions.js";
import { isRejectedCredential, signedOut } from "./errors.js";
import { resolveRequiredToken } from "../credentials/token-resolution.js";
import type { SelectedRegistry } from "./selected-registry.js";

/** A recovery hint can use the outcome of an earlier request, never initiate a lookup. */
export const observedRegistryCredential = (
  endpoint: HttpRegistryEndpoint,
): Effect.Effect<"unknown" | "absent" | "present"> =>
  Effect.gen(function* () {
    const authorization = yield* Effect.serviceOption(RegistryRequestAuthorization);
    if (Option.isNone(authorization)) return "unknown";
    return yield* authorization.value.observedCredential(endpoint);
  });

/** The Registry's canonical answer to "who is this credential". */
interface RegistryIdentity {
  readonly user: Handle;
  readonly registry: string;
  readonly credentialType: string;
  /** `account` carries the whole account's authority; `limited` is narrowed. */
  readonly authority: "account" | "limited";
  /** What a limited credential may do, in the token vocabulary. Null otherwise. */
  readonly permissions: TokenPermissions | null;
  readonly resourceRestrictions: { readonly extensions: ReadonlyArray<string> | null } | null;
  readonly expiresAt: DateTime.Utc | null;
  /** When the sign-in that approved this CLI session authenticated. */
  readonly approvedAt: DateTime.Utc | null;
  /** The trusted publisher behind a workload token. Null otherwise. */
  readonly trustedPublisher: { readonly name: string } | null;
}

/**
 * Read the canonical Registry identity for the resolved credential.
 *
 * A credential the Registry rejects here has already been through renewal, so
 * there is nothing left to try: the person is signed out.
 */
export const currentIdentity = Effect.fn("Identity.current")(function* (
  registry: SelectedRegistry,
) {
  const authClient = yield* AuthClient;
  yield* requireSignedIn(registry);
  const identity = yield* authClient
    .getMe(registry.endpoint)
    .pipe(
      Effect.mapError((error) =>
        isRejectedCredential(error) ? signedOut(registry.endpoint.href, error) : error,
      ),
    );
  return {
    user: identity.userHandle,
    registry: registry.endpoint.href,
    credentialType: identity.tokenType,
    authority: identity.authority,
    permissions: identity.permissions,
    resourceRestrictions: identity.resourceRestrictions,
    expiresAt: identity.expiresAt,
    approvedAt: identity.approvedAt,
    trustedPublisher: identity.trustedPublisher,
  } satisfies RegistryIdentity;
});

/**
 * Refuse before the request when the invocation carries no credential at all.
 *
 * This is the signed-out half of the two states, decided locally: a person who
 * has not signed in is told so without a round trip, and everyone else goes on
 * to whatever their permissions allow.
 */
export const requireSignedIn = Effect.fn("Identity.requireSignedIn")(function* (
  registry: SelectedRegistry,
) {
  yield* resolveRequiredToken(registry.endpoint, registry.defaultEndpoint);
});

/** The token an invocation would present to the selected Registry. */
export const currentToken = Effect.fn("Identity.currentToken")(function* (
  registry: SelectedRegistry,
) {
  const token = yield* resolveRequiredToken(registry.endpoint, registry.defaultEndpoint);
  return token.token;
});
