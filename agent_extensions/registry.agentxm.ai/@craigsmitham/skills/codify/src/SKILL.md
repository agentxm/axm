---
name: codify
description: "Reduce reliance on people and agents remembering instructions in code comments, AGENTS.md, and other documentation by eliminating unnecessary steps and making required behavior automatic or mechanically checked."
disable-model-invocation: true
---

What could go wrong if a contributor never saw the instruction?
Reduce the extent to which correct behavior depends on a person or
agent discovering, interpreting, remembering, and following it.

## Desired outcomes

- **Justified obligations.** Establish what the instruction protects,
  where it applies, and which exceptions are legitimate. A disagreement
  between prose and behavior can reveal a defect in either. Preserve
  optional choices and flag unresolved conflicts before enforcing a rule.

- **Fewer opportunities for error.** Eliminate unnecessary steps and
  decisions first. Derive related outputs from one source, make invalid
  states unrepresentable, or give responsibility to the component that
  already has the information to act.

- **Automatic execution.** Where a step remains necessary, have the
  system perform it at the point of need. A script that someone must
  remember to run still leaves that decision to the caller.

- **Reliable checks.** Where prevention is impractical, check the
  required property at a boundary that covers the affected paths.
  Give actionable feedback while correction is still possible.
  Distinguish a warning, a blocking check, and a guarantee by design.
  If a check relies on a model to interpret the rule, its verdict
  still depends on judgment.

- **Useful guidance.** Retire obsolete instructions and remove redundant
  reminders once their purpose is covered. Preserve rationale, discovery
  cues, public contracts, recovery instructions, and decisions that
  require judgment. Keep remaining direction close to where it matters.

## Appropriate scope

Consider code comments, agent instructions, documentation, checklists,
and the code and workflows they govern within the requested scope.
Treat machine-readable directives embedded in prose or comments as
functional inputs. Preserve their effects.

Prefer existing capabilities. Weigh the consequence and likelihood of
an omission against the cost of implementation, false alarms, delays,
and ongoing upkeep. Keep guidance when a proposed check would enforce
a poor proxy or cost more than the problem warrants.

## Expected result

For an opportunity question, leave the subject unchanged. Identify
where compliance depends on memory, what an omission would affect,
and which changes would most reduce that dependence.

For a change request, implement and verify worthwhile changes within
scope. Exercise the original omission and a nearby valid case.
Show what now happens automatically, what is prevented or detected
and when, and what still depends on judgment or an unchecked path.
