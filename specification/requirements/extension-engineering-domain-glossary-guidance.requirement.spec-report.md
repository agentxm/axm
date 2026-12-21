---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/extension-engineering/domain-glossary-guidance.requirement.spec.md#authors-can-distinguish-designing-a-domain-glossary-from-looking-up-a-term"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Authors can distinguish designing a domain glossary from looking up a term

## Statement

The engineering pack shall show glossary authors how a consuming extension uses a knowledge concept with LLM-drafted, computationally derived, or hand-authored entries and route terminology lookups to the shared glossary.

## Applies to

**Targets:** [AXM](<../axm.system.spec-report.md>)

The engineering skill and knowledge bundle are available together.

## Supports

- [Authoring and creation](<../goals.md#authoring-and-creation>)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/domain-glossary-guidance`.

## Evidence

Repository checks using static, review (per-change).

The route check locates the authoring variants and the term reference. Reviewing the worked example establishes what the consumer can decide from it. Host selection requires separate evidence.

## Verification

- [Repository checks in agent-extension-engineering-domain-glossary.test.ts](<../../scripts/agent-extension-engineering-domain-glossary.test.ts>)

---

[View source](<../../specs/requirements/extension-engineering/domain-glossary-guidance.requirement.spec.md#authors-can-distinguish-designing-a-domain-glossary-from-looking-up-a-term>)
