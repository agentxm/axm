import { HookEventMappingSchema } from "@agentxm/extension-model/unstable/agent-capabilities";
import { HookBehaviorSchema } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
/**
 * Planned or observed output for one extension and agent.
 *
 * Plans, applied changes, and inspections share this shape. Runtime
 * availability requires separate evidence.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Schema from "effect/Schema";
import { NativeUnitReferenceSchema } from "../locations/index.js";
import { HookEvidenceStatusSchema } from "./hook-evidence.js";
import { ExtensionTypeSchema } from "@agentxm/extension-model/unstable/extensions/common";

export const AgentOutputReasonCodeSchema = Schema.Literals([
  "supported",
  "no-configured-agents",
  "unknown-agent",
  "native-capability-unavailable",
  "axm-capability-unavailable",
  "project-only",
  "scope-not-modeled",
  "container-owned",
  "extension-absent",
  "extension-disabled",
  "extension-missing",
  "projection-missing",
  "verified-native-unit",
  "native-projection-not-current",
  "native-content-conflict",
  "native-location-unverified",
  "native-observation-unavailable",
  "planned-native-unit",
  "no-applicable-native-unit",
  "plan-step-blocked",
  "managed-region-absent",
  "managed-region-complete",
  "managed-region-malformed",
  "hook-native-writer-unavailable",
  "hook-native-implementation-unavailable",
  "hook-native-implementation-ambiguous",
  "hook-native-conditional",
  "hook-configuration-invalid",
  "hook-native",
  "stale-projection",
  "mcp-absent",
  "mcp-disabled",
  "mcp-unmanaged",
  "mcp-unsupported",
  "mcp-unverified",
  "mcp-blocked",
  "subagent-implementation-unavailable",
  "subagent-native-writer-unavailable",
  "subagent-native-layout-unavailable",
  "subagent-portable-instructions-unavailable",
  "subagent-runtime-reference-unresolved",
  "subagent-native-proof-unavailable",
  "subagent-native-render-unavailable",
  "subagent-placement-disabled",
  "subagent-placement-misconfigured",
  "subagent-placement-unsupported",
  "subagent-placement-unverified",
  "subagent-native-implementation",
  "agent-not-configured",
]).annotate({
  identifier: "AgentOutputReasonCode",
  description: "Published reasons for an agent output status.",
});

export type AgentOutputReasonCode = typeof AgentOutputReasonCodeSchema.Type;

export const AgentOutputStatusSchema = Schema.Struct({
  extensionType: ExtensionTypeSchema,
  name: Schema.String,
  agentId: Schema.String,
  outcome: Schema.Literals([
    "projected",
    "current",
    "not-applicable",
    "unsupported",
    "blocked",
    "failed",
  ] as const),
  reasonCode: AgentOutputReasonCodeSchema,
  reason: Schema.String,
  manualActions: Schema.optionalKey(Schema.Array(Schema.String)),
  mechanism: Schema.optional(Schema.String),
  path: Schema.optional(Schema.String),
  nativeUnits: Schema.optional(Schema.Array(NativeUnitReferenceSchema)),
  hookResolution: Schema.optionalKey(
    Schema.Struct({
      status: Schema.Literals(["selected", "conditional", "ambiguous", "unsupported"]),
      canWrite: Schema.Boolean,
      implementationIds: Schema.Array(Schema.String),
    }),
  ),
  hook: Schema.optionalKey(
    Schema.Struct({
      implementationId: Schema.String,
      protocol: Schema.String,
      bindings: Schema.Array(
        Schema.Struct({
          id: Schema.String,
          event: Schema.String,
          matcher: Schema.optionalKey(Schema.String),
          runtime: Schema.String,
          entrypoint: Schema.String,
          behavior: HookBehaviorSchema,
          native: HookEventMappingSchema,
        }),
      ),
      conditions: Schema.Array(Schema.String),
      configuration: Schema.Struct({
        status: Schema.Literals(["valid", "invalid", "not-evaluated"]),
        fields: Schema.Array(
          Schema.Struct({
            key: Schema.String,
            source: Schema.Literals(["consumer", "default", "unset"]),
            value: Schema.NullOr(Schema.Union([Schema.String, Schema.Number, Schema.Boolean])),
            redacted: Schema.Boolean,
          }),
        ),
        issues: Schema.Array(Schema.Struct({ key: Schema.String, message: Schema.String })),
      }),
      runtimeAvailability: Schema.Literal("unverified"),
      nativeInvocation: Schema.Literal("not-observed"),
      fixtureEvidence: HookEvidenceStatusSchema,
    }),
  ),
}).annotate({
  identifier: "AgentOutputStatus",
  title: "Agent Output Status",
  description:
    "Planned or observed output for one extension and agent. Runtime availability requires separate evidence.",
});

export type AgentOutputStatus = typeof AgentOutputStatusSchema.Type;
