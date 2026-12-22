import * as Effect from "effect/Effect";
import * as Result from "effect/Result";
import * as Schema from "effect/Schema";
import {
  AGENTS_BY_ID,
  evaluateHookInstallability,
} from "@agentxm/extension-model/unstable/agent-capabilities";
import { HookManifestSchema } from "@agentxm/extension-model/unstable/hooks/manifest-schema";
import { isManifestJsonParseFailure } from "../shared/manifest-json.js";
import type { ManifestRuleContext, HookContent } from "../../context.js";
import type { AdvisoryFinding, AdvisoryRule } from "../../rule.js";
import { manifestFilenameForType } from "@agentxm/extension-model/unstable/extensions/common";

const RULE_ID = "hook/native-bindings-supported";
export const nativeBindingsSupportedRule: AdvisoryRule<ManifestRuleContext<HookContent>> = {
  id: RULE_ID,
  description: "Native Hook events preserve every required behavior.",
  kind: "advisory",
  severity: "error",
  check: (context) => {
    if (
      context.subject.hookJson === undefined ||
      isManifestJsonParseFailure(context.subject.hookJson)
    )
      return Effect.succeed([]);
    const decoded = Schema.decodeUnknownResult(HookManifestSchema)(context.subject.hookJson, {
      onExcessProperty: "error",
    });
    if (Result.isFailure(decoded)) return Effect.succeed([]);
    const findings: Array<AdvisoryFinding> = [];
    for (const implementation of decoded.success.implementations) {
      for (const binding of implementation.bindings) {
        const verdict = evaluateHookInstallability(
          AGENTS_BY_ID[implementation.protocol],
          binding,
          decoded.success.bindings[binding.id],
          "publication",
        );
        if (!verdict.installable)
          findings.push({
            kind: "advisory",
            ruleId: RULE_ID,
            severity: "error",
            message: `Implementation '${implementation.id}', binding '${binding.id}': ${verdict.reason}`,
            location: { file: manifestFilenameForType("hook") },
          });
      }
    }
    return Effect.succeed(findings);
  },
};
