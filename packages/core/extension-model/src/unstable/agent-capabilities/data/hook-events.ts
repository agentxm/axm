/** Expand reviewed native facts without inferring a shared contract from an event name. */
import type { ConfigurableAgentId } from "../identity.js";
import type {
  HookEventMapping,
  HookMatcher,
  HookMechanismFamily,
  HookToolMapping,
} from "../schema.js";

type EventFacts = Pick<HookEventMapping, "nativeName" | "phase" | "frequency"> &
  Partial<Omit<HookEventMapping, "sources" | "lastVerified" | "failure">> & {
    readonly failure?: Partial<HookEventMapping["failure"]>;
  };

interface HookFacts {
  readonly protocol: ConfigurableAgentId;
  readonly reviewedAt: HookEventMapping["lastVerified"];
  readonly sources: HookEventMapping["sources"];
  readonly conditions?: readonly string[];
  readonly limitations: readonly string[];
  readonly mechanism: readonly [HookMechanismFamily, ...HookMechanismFamily[]];
  readonly events: readonly [EventFacts, ...EventFacts[]];
  readonly tools?: Readonly<Record<string, HookToolMapping["canonical"]>>;
}

const noMatcher: HookMatcher = { kind: "none-imperative", example: null, notes: null };
const unknownFailure: HookEventMapping["failure"] = {
  missingExecutable: "unknown",
  launchError: "unknown",
  timeout: "unknown",
  abnormalTermination: "unknown",
  invalidOutput: "unknown",
  skipped: "unknown",
};

/** A source date describes the review of these records. Only verification records host exercise. */
export const reviewedHooks = ({
  protocol,
  reviewedAt,
  sources,
  conditions = [],
  limitations,
  mechanism,
  events: [first, ...rest],
  tools = {},
}: HookFacts) => {
  const provenance = { sources, lastVerified: reviewedAt };
  const event = ({ failure, ...facts }: EventFacts): HookEventMapping => ({
    mechanism: "command-stdin",
    matcher: noMatcher,
    participants: "unknown",
    coverage: "unknown",
    input: [],
    effects: [],
    toolProfile: "unknown",
    output: "No control effect established.",
    precedence: "Unknown",
    failure: { ...unknownFailure, ...failure },
    limitations: [],
    ...facts,
    ...provenance,
  });
  return {
    protocol,
    mechanism,
    sources,
    review: {
      reviewedAt,
      sources,
      claimScope:
        "Native Hook events and handler contracts. Registration and runtime evidence are separate.",
      conditions,
      limitations,
    },
    events: [event(first), ...rest.map(event)],
    tools: Object.entries(tools).map(([nativeName, canonical]) => ({
      nativeName,
      canonical,
      ...provenance,
    })),
  } as const;
};

export const regex = (example: string, notes: string | null = null): HookMatcher => ({
  kind: "regex",
  example,
  notes,
});

/** A native-only registration with no shared timing or decision claim by default. */
export const nativeEvent = (
  nativeName: string,
  phase: string,
  facts: Partial<EventFacts> = {},
): EventFacts => ({ nativeName, phase, frequency: "Per matching occurrence", ...facts });

/** Opt in to these boundaries only for an actual pending call or dispatched result. */
export const beforeTool = (nativeName: string, facts: Partial<EventFacts>): EventFacts =>
  nativeEvent(nativeName, "Before tool dispatch", {
    canonical: "PreToolUse",
    frequency: "Per matching pending call",
    input: ["tool_name", "tool_input"],
    toolProfile: "absent",
    ...facts,
  });

export const afterTool = (nativeName: string, facts: Partial<EventFacts>): EventFacts =>
  nativeEvent(nativeName, "After tool execution", {
    canonical: "PostToolUse",
    frequency: "Per matching completed call",
    input: ["tool_name", "tool_input", "tool_response"],
    toolProfile: "absent",
    ...facts,
  });

export const permissionRequest = (facts: Partial<EventFacts>): EventFacts =>
  nativeEvent("PermissionRequest", "Before a discretionary approval", {
    coverage: "partial",
    input: ["tool_name", "tool_input"],
    limitations: ["Only calls that need an approval decision reach this event."],
    ...facts,
  });

export const sessionStart = (sources: string, facts: Partial<EventFacts>): EventFacts =>
  nativeEvent("SessionStart", "When starting or restoring a session", {
    frequency: sources,
    input: ["source"],
    ...facts,
  });

export const promptSubmit = (facts: Partial<EventFacts>): EventFacts =>
  nativeEvent("UserPromptSubmit", "Before processing a submission", {
    input: ["prompt"],
    ...facts,
  });

export const stop = (facts: Partial<EventFacts>): EventFacts =>
  nativeEvent("Stop", "At the end of a turn", {
    frequency: "Per attempted completion",
    input: ["stop_hook_active"],
    ...facts,
  });
