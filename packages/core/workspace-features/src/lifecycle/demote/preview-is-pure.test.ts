import * as Effect from "effect/Effect";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { afterEach } from "vitest";

import {
  countUnitStates,
  deriveOperationOutcome,
  OperationRefused,
} from "@agentxm/workspace-kernel/operations";

import { makeLifecycleFixture, type LifecycleFixture } from "../testing.js";
import { writeLocalSkillPackage } from "../../testing/local-packages.js";
import { DEMOTE_RISK_CONDITION_ID } from "./demote-to-external-source.js";
import { authoringTypes, previewDemote, writeAuthoringPackage } from "./test-helpers.js";

// Two clauses this file once carried are now stated corpus-wide and bind
// demote directly: that a preview and an approved apply describe the same
// decision (`cli/preview-does-not-consume-approval`) and that an unattended
// apply without approval stops naming the approval
// (`cli/approval-required-names-a-valid-recovery`). Route flag grammar is
// `cli/preview-uses-the-canonical-flag`'s.

const REVIEW = "review";
const FQN = `@acme/skills/${REVIEW}`;

describe("Demote preview purity", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
  });

  /** A workspace authoring `review`, with a local package that would replace it. */
  const authoredWorkspace = (): {
    readonly workspace: LifecycleFixture;
    readonly replacement: string;
    readonly before: Readonly<Record<string, string>>;
  } => {
    const workspace = makeLifecycleFixture({
      sources: "live",
      settings: { owner: "@acme", agents: [], skills: { [REVIEW]: "workspace" } },
    });
    cleanups.push(workspace.cleanup);
    writeAuthoringPackage(workspace.root, authoringTypes[0], REVIEW, { parent: "skills" });
    const replacement = writeLocalSkillPackage(workspace.root, {
      name: REVIEW,
      description: "Replacement guidance.",
    });
    return { workspace, replacement, before: workspace.snapshot() };
  };

  it.effect("a previewed demotion changes nothing and names the replacement it would apply", () => {
    const { workspace, replacement, before } = authoredWorkspace();
    return workspace
      .provide(
        Effect.gen(function* () {
          const resolution = yield* previewDemote({ fqn: FQN, source: replacement });

          expect(resolution.name).toBe("Demote workspace extension");
          expect(deriveOperationOutcome(resolution)).toBe("previewed");
          expect(countUnitStates(resolution.units).committed).toBe(0);
          expect(resolution.units).toEqual([expect.objectContaining({ label: `Demote ${FQN}` })]);
          expect(resolution.riskConditions).toEqual(
            expect.arrayContaining([expect.objectContaining({ id: DEMOTE_RISK_CONDITION_ID })]),
          );
          expect(workspace.snapshot()).toEqual(before);
          expect(workspace.exists(`skills/${REVIEW}/skill.json`)).toBe(true);
          expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
        }),
      )
      .pipe(Effect.provide(NodeServices.layer));
  });

  it.effect(
    "a previewed demotion of a non-authored extension reports the conflict and changes nothing",
    () => {
      const { workspace, replacement, before } = authoredWorkspace();
      return workspace
        .provide(
          Effect.gen(function* () {
            const failure = yield* previewDemote({
              fqn: "@acme/skills/missing",
              source: replacement,
            }).pipe(Effect.flip);

            expect(failure).toBeInstanceOf(OperationRefused);
            if (failure instanceof OperationRefused) {
              expect(failure.category).toBe("conflict");
            }
            expect(workspace.snapshot()).toEqual(before);
            expect(workspace.interactionState().confirmApplyChangesCalls).toEqual([]);
          }),
        )
        .pipe(Effect.provide(NodeServices.layer));
    },
  );
});
