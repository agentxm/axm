import * as Effect from "effect/Effect";
import {
  extensionTypeSentenceLabels,
  toExtensionTypePlural,
} from "@agentxm/extension-model/unstable/extensions/common";
import type { AdvisoryRule, LintFinding } from "@agentxm/extension-content/lint";
import type { WorkspaceRuleContext } from "../../workspace-context.js";
import {
  settingsDisplayPath,
  workspaceDisplayPath,
} from "@agentxm/workspace-kernel/workspace-state";
import { EMPTY_LINT_FINDINGS } from "./helpers/empty.js";

const RULE_ID = "workspace/authored-extension-declared";

export const authoredExtensionDeclaredRule: AdvisoryRule<WorkspaceRuleContext> = {
  id: RULE_ID,
  description:
    "Authored extensions in standard authoring folders are declared in workspace settings.",
  kind: "advisory",
  severity: "warning",
  check: (context) =>
    context.authoredExtensions === undefined
      ? Effect.succeed(EMPTY_LINT_FINDINGS)
      : context.authoredExtensions.pipe(
          Effect.map((extensions) =>
            extensions
              .filter((authored) => !authored.declared)
              .map((authored) => {
                const display = workspaceDisplayPath(context.subject.root, authored.path);
                return {
                  kind: "advisory",
                  ruleId: RULE_ID,
                  severity: "warning",
                  message: `Authored ${extensionTypeSentenceLabels[authored.type]} '${authored.owner}/${toExtensionTypePlural(authored.type)}/${authored.name}' version ${authored.version} at ${display} is not declared in ${settingsDisplayPath(context.subject.scope)}.`,
                  location: { file: display },
                } satisfies LintFinding;
              }),
          ),
        ),
};
