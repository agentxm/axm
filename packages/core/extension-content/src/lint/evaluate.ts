/**
 * Pure evaluator for the lint engine.
 *
 * `evaluateContexts(rules, contexts, config)` pairs each rule with each context,
 * invokes `rule.check`, applies severity overrides from `config.rules`, and
 * drops findings from rules configured `"off"`.
 *
 * Both functions are plain `Effect` values; neither requires a Layer or an
 * ambient service. See the `lint-engine` design doc §3 for the rationale
 * behind library primitives over a central engine service.
 *
 * @experimental This API is unstable and may change without notice.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect";
import type { LintConfig, LintRuleSeverity } from "./config.js";
import type { LintFinding, LintRule, Severity } from "./rule.js";

// -----------------------------------------------------------------------------
// Evaluated — the (rule, context, findings) triple
// -----------------------------------------------------------------------------

/**
 * One `(rule, context, findings)` evaluation result.
 *
 * `findings` is emitted after severity overrides from `config.rules` have been
 * applied; rule-level severity is the platform default, finding-level severity
 * is the effective post-override severity.
 *
 * @experimental This API is unstable and may change without notice.
 */
export interface Evaluated<C, E = never> {
  readonly rule: LintRule<C, E>;
  readonly context: C;
  readonly findings: ReadonlyArray<LintFinding>;
}

// -----------------------------------------------------------------------------
// Severity override
// -----------------------------------------------------------------------------

/**
 * Translate a `LintRuleSeverity` config value into an effective `Severity`
 * or the `"off"` sentinel. `"warn"` maps to `"warning"` so downstream code
 * sees the canonical three-severity alphabet.
 *
 * `config.rules` keys are exact rule ids with no wildcard / glob support in v1;
 * see `./config.ts` for the schema.
 */
const translateConfigValue = (value: LintRuleSeverity): Severity | "off" => {
  switch (value) {
    case "warn":
      return "warning";
    case "off":
    case "info":
    case "error":
      return value;
  }
};

const resolveEffectiveSeverity = (
  defaultSeverity: Severity,
  override: LintRuleSeverity | undefined,
): Severity | "off" => (override === undefined ? defaultSeverity : translateConfigValue(override));

const withSeverity = (finding: LintFinding, severity: Severity): LintFinding => ({
  ...finding,
  severity,
});

// -----------------------------------------------------------------------------
// evaluateContexts
// -----------------------------------------------------------------------------

/**
 * Pair each rule with each context, run `rule.check`, apply severity overrides
 * from `config.rules`, and return one `Evaluated<C>` per pair.
 *
 * Findings whose configured severity is `"off"` are suppressed entirely; the
 * `Evaluated` entry still ships (with an empty `findings` array) so consumers
 * that group by rule still see the rule ran.
 *
 * Rules are evaluated in catalog order; contexts are evaluated in caller
 * order. Rule-context invocation is sequential within a single
 * `evaluateContexts` call so tests can observe deterministic ordering. Rule errors propagate
 * through the effect.
 *
 * @experimental This API is unstable and may change without notice.
 *
 * @example
 * ```ts
 * import { evaluateContexts, skillRules, buildSkillRuleContexts, platformCanonicalLintConfig } from "@agentxm/extension-content/lint"
 *
 * const contexts = buildSkillRuleContexts({ installedSkills: [] })
 * evaluateContexts(skillRules, contexts, platformCanonicalLintConfig)
 * ```
 */
export const evaluateContexts = <C, E>(
  rules: ReadonlyArray<LintRule<C, E>>,
  contexts: ReadonlyArray<C>,
  config: LintConfig,
): Effect.Effect<ReadonlyArray<Evaluated<C, E>>, E> =>
  Effect.forEach(
    rules.flatMap((rule) => contexts.map((context) => ({ rule, context }))),
    ({ rule, context }) => evaluateOne(rule, context, config),
    { concurrency: 1 },
  );

const evaluateOne = <C, E>(
  rule: LintRule<C, E>,
  context: C,
  config: LintConfig,
): Effect.Effect<Evaluated<C, E>, E> =>
  rule.enabledByDefault === false && config.rules?.[rule.id] === undefined
    ? Effect.succeed({ rule, context, findings: [] })
    : Effect.map(rule.check(context), (rawFindings) => ({
        rule,
        context,
        findings: applySeverityConfig(rule, rawFindings, config),
      }));

const applySeverityConfig = <C, E>(
  rule: LintRule<C, E>,
  findings: ReadonlyArray<LintFinding>,
  config: LintConfig,
): ReadonlyArray<LintFinding> => {
  const override = config.rules?.[rule.id];
  const effective = resolveEffectiveSeverity(rule.severity, override);
  if (effective === "off") {
    return [];
  }
  return findings.map((finding) => withSeverity(finding, effective));
};
