/** Only replacing existing instruction settings requires their reader and location. */
import type * as Effect from "effect/Effect";
import type * as Scope from "effect/Scope";
import type { SettingsReader, WorkspaceLocation } from "../../workspace-state/index.js";
import { reconcileInstructions } from "../index.js";

const request = {
  workspaceRoot: "/workspace",
  scope: "project",
  configuredAgents: [],
  config: { fileName: "AGENTS.md", gitignoreAliases: true },
} as const;

declare const transition: Effect.Effect<"changed", "declined", Scope.Scope>;
const _refresh = reconcileInstructions(request);
const _change = reconcileInstructions({ ...request, transition });
const _replace = reconcileInstructions({
  ...request,
  supersededConfig: request.config,
  transition,
});

// @ts-expect-error Retiring superseded aliases needs the transition to their replacement.
void reconcileInstructions({ ...request, supersededConfig: request.config });

type Equal<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Check<T extends true> = T;
export type ReconciliationContract = [
  Check<Equal<Effect.Success<typeof _refresh>["transition"], void>>,
  Check<Equal<Effect.Success<typeof _change>["transition"], "changed">>,
  Check<Equal<Effect.Error<typeof _change>, "declined" | Effect.Error<typeof _refresh>>>,
  Check<Equal<Effect.Services<typeof _change>, Scope.Scope | Effect.Services<typeof _refresh>>>,
  Check<
    Equal<
      Exclude<Effect.Services<typeof _replace>, Effect.Services<typeof _change>>,
      SettingsReader | WorkspaceLocation
    >
  >,
];
