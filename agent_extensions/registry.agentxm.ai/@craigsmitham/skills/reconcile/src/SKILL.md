---
name: reconcile
description: Detect and resolve unintended divergence across a codebase or specified scope while preserving legitimate differences.
disable-model-invocation: true
---

Reconciliation restores consistency among related parts of a
system that are expected to agree.

## Desired outcomes

- **Visible divergence.** Unintended differences in meaning,
  behavior, assumptions, and representations are identifiable,
  together with their practical consequences.

- **Semantic consistency.** Related parts agree on the facts,
  concepts, rules, and obligations they share.

- **Established authority.** The basis for resolving discrepancies
  is clear and supported by applicable requirements, ownership,
  intent, and evidence.

- **Preserved distinctions.** Legitimate differences in purpose,
  context, audience, version, and operating conditions remain intact.

- **Coherent evolution.** Changes to shared knowledge are reflected
  wherever their consequences apply. Superseded assumptions and
  contradictory representations no longer persist unintentionally.

- **Reduced recurrence.** The design limits opportunities for the
  same divergence to arise again, proportionate to its likelihood
  and consequences.

- **Demonstrable consistency.** Evidence establishes agreement
  across the affected representations and behaviors.

## Appropriate scope

Consistency concerns shared meaning and obligations. Related
representations may differ in form, detail, and implementation.

Recency, frequency, and existing behavior alone do not establish
correctness. Where authority or intended meaning remains uncertain,
the discrepancy and its consequences remain explicit.

Consolidation, shared definitions, generation, and consistency
checks are justified when their benefits outweigh the coupling
and maintenance obligations they introduce.

## Expected result

For an opportunity question, the user receives an assessment of
material drift, its significance, likely causes, and worthwhile
ways to resolve it. The subject remains unchanged.

For a change request, unintended divergence is resolved within
the authorized scope. Evidence establishes restored consistency,
legitimate remaining differences, and any unresolved uncertainty.
