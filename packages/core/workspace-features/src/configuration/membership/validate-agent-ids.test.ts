import { expect, expectTypeOf, it } from "vitest";
import * as Result from "effect/Result";
import type { ConfigurableAgentId } from "@agentxm/extension-model/unstable/agent-capabilities/identity";
import type { OperationRefused } from "@agentxm/workspace-kernel/operations";
import { validateAgentId } from "../index.js";

it("a validated local ID needs no second guard for a configurable agent lookup", () => {
  const selected = validateAgentId("claude-code");
  expectTypeOf(selected).toEqualTypeOf<Result.Result<ConfigurableAgentId, OperationRefused>>();
  expectTypeOf<ReadonlyArray<string>>().not.toExtend<Parameters<typeof validateAgentId>[0]>();
  expect(Result.getOrThrow(selected)).toBe("claude-code");
});

it("a known hosted agent gets installation guidance instead of a spelling correction", () => {
  const refusal = validateAgentId("chatgpt").pipe(Result.flip, Result.getOrThrow);
  expect(refusal.category).toBe("validation");
  expect(refusal.detail).toContain("hosted agent");
  expect(refusal.suggestions).toMatchObject([{ url: expect.any(String) }]);
});
