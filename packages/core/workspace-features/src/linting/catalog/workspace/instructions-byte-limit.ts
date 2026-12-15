import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import type { AdvisoryFinding, AdvisoryRule } from "@agentxm/extension-content/lint";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import { EMPTY_ADVISORY_FINDINGS } from "./helpers/empty.js";

const RULE_ID = "workspace/instructions-byte-limit";

export const instructionsByteLimitRule: AdvisoryRule<WorkspaceRuleContext> = {
  id: RULE_ID,
  description: "Instruction files fit the configured readers' per-file byte limits.",
  kind: "advisory",
  severity: "warning",
  check: (context) =>
    Effect.gen(function* () {
      if (context.instructions === undefined) return EMPTY_ADVISORY_FINDINGS;
      const snapshot = yield* context.instructions.snapshot;
      if (Option.isNone(snapshot)) return EMPTY_ADVISORY_FINDINGS;
      return snapshot.value.status.items.flatMap((item): AdvisoryFinding[] => {
        if (item.sizeWarning === undefined) return [];
        const prefix = `${context.subject.root}/`;
        return [
          {
            kind: "advisory",
            ruleId: RULE_ID,
            severity: "warning",
            message: item.sizeWarning,
            location: {
              file: item.sourceFile.startsWith(prefix)
                ? item.sourceFile.slice(prefix.length)
                : item.sourceFile,
            },
          },
        ];
      });
    }),
};
