/**
 * `skill/frontmatter-standard-valid` — SKILL.md metadata conforms to the
 * pinned Agent Skills specification and reference validator.
 *
 * Parsing failures are owned by `skill/frontmatter-parseable`; this rule
 * returns no findings until the frontmatter is a YAML mapping.
 *
 * @experimental This API is unstable and may change without notice.
 */

import * as Effect from "effect/Effect";
import * as Predicate from "effect/Predicate";
import { findFrontmatterBoundaries, readFrontmatterYaml } from "../../../content/frontmatter.js";
import { validateSkillFrontmatter } from "../../../content/skill-content.js";
import type { SkillRuleContext } from "../../context.js";
import type { AdvisoryFinding, AdvisoryRule } from "../../rule.js";

const RULE_ID = "skill/frontmatter-standard-valid";
const SKILL_MD = "SKILL.md";
const decoder = new TextDecoder("utf-8", { fatal: false, ignoreBOM: true });

const finding = (message: string): AdvisoryFinding => ({
  kind: "advisory",
  ruleId: RULE_ID,
  severity: "error",
  message,
  location: { file: SKILL_MD, line: 1 },
});

export const frontmatterStandardValidRule: AdvisoryRule<SkillRuleContext> = {
  id: RULE_ID,
  enabledByDefault: false,
  description: "SKILL.md metadata conforms to the pinned Agent Skills standard.",
  kind: "advisory",
  severity: "error",
  check: (context) =>
    Effect.gen(function* () {
      const exists = yield* context.files.exists(SKILL_MD);
      if (!exists) return [];
      const content = yield* context.files.readBytes(SKILL_MD).pipe(
        Effect.map((bytes) => decoder.decode(bytes)),
        Effect.catch(() => Effect.succeed(undefined)),
      );
      if (content === undefined) return [];
      const bounds = findFrontmatterBoundaries(content);
      if (bounds === undefined) return [];
      const parsed = yield* readFrontmatterYaml(content.slice(bounds.yamlStart, bounds.yamlEnd));
      if (!parsed.ok || !Predicate.isObject(parsed.value)) return [];
      const validation = validateSkillFrontmatter(parsed.value, context.subject.expectedName);
      return validation.valid ? [] : validation.errors.map(finding);
    }),
};
