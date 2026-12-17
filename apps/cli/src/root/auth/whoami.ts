import { registryFlag } from "../../cli-flags/index.js";
import * as DateTime from "effect/DateTime";
import { DateTimeUtcSchema } from "@agentxm/extension-model/unstable/date-time";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Command } from "effect/cli";

import {
  currentIdentity,
  describeTokenPermissions,
  selectedRegistry,
  TokenPermissionsSchema,
} from "@agentxm/registry-access/authentication";
import { emitResult, recordDoc } from "../../screen/index.js";
import { observeUnit } from "@agentxm/workspace-kernel/operations";
import { withLiveOperation } from "../../operation-lifecycle.js";
import { withArgvTracking } from "../../cli-runtime/index.js";
import { coerceAuthFailure } from "../../feature-errors.js";
import { withRuntime } from "../../runtime.js";
import { readOnlyCapabilities, withCommandCapabilities } from "../shared/command-capabilities.js";

export const WhoamiDocumentSchema = Schema.Struct({
  user: Schema.String,
  registry: Schema.String,
  credentialType: Schema.String,
  authority: Schema.Literals(["account", "limited"]),
  permissions: Schema.NullOr(TokenPermissionsSchema),
  resourceRestrictions: Schema.NullOr(
    Schema.Struct({ extensions: Schema.NullOr(Schema.Array(Schema.String)) }),
  ),
  expiresAt: Schema.NullOr(DateTimeUtcSchema),
  approvedAt: Schema.NullOr(DateTimeUtcSchema),
  trustedPublisher: Schema.NullOr(Schema.Struct({ name: Schema.String })),
});

export const handleWhoami = Effect.fn("AuthWhoami.handle")(
  function* () {
    const registry = yield* selectedRegistry("Reading the signed-in identity");

    const identity = yield* withLiveOperation(
      { name: `Check identity on ${registry.host}`, mode: "query" },
      observeUnit(
        { id: "identity", label: `identity on ${registry.host}` },
        currentIdentity(registry),
      ),
    );

    yield* emitResult(identity, WhoamiDocumentSchema, () => {
      const restrictions = identity.resourceRestrictions?.extensions ?? null;
      return recordDoc({
        tone: "neutral",
        verdict: `Authenticated as ${identity.user}`,
        fields: [
          { label: "Registry", value: identity.registry },
          { label: "Credential", value: identity.credentialType },
          identity.trustedPublisher === null
            ? undefined
            : { label: "Trusted publisher", value: identity.trustedPublisher.name },
          {
            label: "Authority",
            value:
              identity.authority === "account" ? "everything your permissions allow" : "limited",
          },
          ...(identity.authority === "account"
            ? []
            : [
                { label: "Can do", value: describeTokenPermissions(identity.permissions) },
                {
                  label: "Extensions",
                  value:
                    restrictions === null
                      ? "unrestricted"
                      : restrictions.length === 0
                        ? "none"
                        : restrictions.join(", "),
                },
              ]),
          identity.approvedAt === null
            ? undefined
            : { label: "Approved", value: DateTime.formatIso(identity.approvedAt) },
          {
            label: "Expires",
            value:
              identity.expiresAt === null ? "unavailable" : DateTime.formatIso(identity.expiresAt),
          },
        ],
      });
    });
  },
  Effect.mapError(coerceAuthFailure),
  Effect.asVoid,
);

const whoamiConfig = { registry: registryFlag } as const;

export const whoamiCommand = Command.make("whoami", whoamiConfig, ({ registry }) =>
  handleWhoami().pipe(withRuntime({ registry })),
).pipe(
  withArgvTracking(whoamiConfig),
  withCommandCapabilities(readOnlyCapabilities()),
  Command.withDescription("Show current authenticated identity"),
  Command.withExamples([
    { command: "axm whoami", description: "Check who you're authenticated as" },
    { command: "axm whoami --json", description: "Get identity as JSON for scripts" },
  ]),
);
