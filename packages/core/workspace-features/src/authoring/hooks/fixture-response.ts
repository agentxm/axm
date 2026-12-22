import * as Schema from "effect/Schema";
import * as Result from "effect/Result";
import type {
  HookFixture,
  HookImplementation,
} from "@agentxm/extension-model/unstable/hooks/manifest-schema";

type Meaning = NonNullable<HookFixture["expect"]["response"]>;
const preToolOutput = Schema.decodeUnknownResult(
  Schema.fromJsonString(
    Schema.Struct({
      hookSpecificOutput: Schema.Struct({
        hookEventName: Schema.Literal("PreToolUse"),
        permissionDecision: Schema.Literal("deny"),
        permissionDecisionReason: Schema.optionalKey(Schema.String),
      }),
    }),
  ),
);

/** Classify the documented denial subset only. Never interpret one host's output on another. */
export const fixtureResponse = (
  protocol: HookImplementation["protocol"],
  event: string,
  observation: { readonly exitCode: number; readonly stdout: string } | undefined,
): Meaning | "unclassified" => {
  if (!observation) return "failure";
  if ((protocol !== "claude-code" && protocol !== "codex") || event !== "PreToolUse")
    return "unclassified";
  if (observation.exitCode === 2) return "deny-call";
  if (observation.exitCode !== 0) return "failure";
  if (!observation.stdout.trim()) return "abstain";
  if (Result.isSuccess(preToolOutput(observation.stdout, { onExcessProperty: "error" })))
    return "deny-call";
  return "unclassified";
};
