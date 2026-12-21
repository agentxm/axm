---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/knowledge/inspection/diagnostics-name-their-rule-set.requirement.spec.md#knowledge-diagnostics-separate-okf-conformance-from-profile-and-safety-checks"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Knowledge diagnostics separate OKF conformance from profile and safety checks

## Statement

When inspecting a Knowledge bundle, AXM shall name on every diagnostic exactly one rule set, reporting OKF conformance, with the failed rule, only for a failure of one of the three OKF 0.2 §11 conformance rules, the AgentXM profile for every other knowledge-quality check including guidance OKF leaves soft, and Registry safety for limits, containment, active content, and secrets.

## Applies to

**Targets:** [Extension Content](<../components/extension-content/extension-content.component.spec-report.md>)

OKF 0.2 §11 is the complete base conformance contract; every other OKF constraint is soft guidance.

Rule 3 holds an index to §8 (no frontmatter beyond a bundle-root okf_version, entries grouped under headings) and a log to the one §9 MUST (ISO 8601 date headings); log frontmatter and newest-first ordering, which §9 does not require, are profile.

## Supports

- [Knowledge access](<../goals.md#knowledge-access>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

People and agents need to locate the relevant guidance while working with the current command or extension.

### Origin

Established as `knowledge/inspection/diagnostics-name-their-rule-set`.

- [`agent_extensions/registry.agentxm.ai/@craigsmitham/skills/okf/src/references/SPEC.md`](<../../agent_extensions/registry.agentxm.ai/@craigsmitham/skills/okf/src/references/SPEC.md>)

- [`packages/core/extension-content/src/knowledge/okf.test.ts`](<../../packages/core/extension-content/src/knowledge/okf.test.ts>)

## Evidence

Memory checks using example, model (per-change).

## Verification

- [Memory checks in diagnostics-name-their-rule-set.test.ts](<../../packages/core/extension-content/src/knowledge/diagnostics-name-their-rule-set.test.ts>)

---

[View source](<../../specs/requirements/knowledge/inspection/diagnostics-name-their-rule-set.requirement.spec.md#knowledge-diagnostics-separate-okf-conformance-from-profile-and-safety-checks>)
