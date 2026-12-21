---
type: requirement-spec
id: extension-engineering_domain-glossary-guidance
verification:
  - name: "Repository checks in agent-extension-engineering-domain-glossary.test.ts"
    source: ../../../scripts/agent-extension-engineering-domain-glossary.test.ts
---

# Authors can distinguish designing a domain glossary from looking up a term

## Statement

The engineering pack shall show glossary authors how a consuming extension uses a knowledge concept with LLM-drafted, computationally derived, or hand-authored entries and route terminology lookups to the shared glossary.

## Applies to

**Targets:** [AXM](../../axm.system.spec.md)

The engineering skill and knowledge bundle are available together.

## Supports

- [Authoring and creation](../../axm.system.spec.md#authoring-and-creation)

## Rationale

The author needs to identify which material they control and what will be available to another user.

### Origin

Established as `extension-engineering/domain-glossary-guidance`.

## Evidence

Repository checks using static, review (per-change).

The route check locates the authoring variants and the term reference. Reviewing the worked example establishes what the consumer can decide from it. Host selection requires separate evidence.
