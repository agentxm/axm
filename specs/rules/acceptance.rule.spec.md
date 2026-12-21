---
type: rule-spec
---

# Keep one accepted source for each decision

## Statement

Maintainers accept changes to AXM product and engineering intent through
review and integration of dotspec sources into main. Each obligation retains
one identity across source moves. Retiring a decision records the reason and
any successor. A retired identity stays retired.

A test records a way to check a decision. An execution produces evidence
for that revision, boundary and selection. A skipped or unexecuted case
remains unverified. Implementation or an execution alone cannot change the
obligation. Open decisions remain explicit questions.

## Applies to

**Targets:** [AXM](../axm.system.spec.md).

For an external contract, specify the local adoption and conformance expected
of AXM. The contract producer owns the external definition.

## Rationale

The same result can be checked by different procedures. A change to test
selection, location or runtime can alter the available evidence without
changing the decision.

## Authority

The [decision record](../../docs/architecture/decisions/specification-authority.md)
explains the transition. [Contributor guidance](../../contributing/guides/specifications.md)
describes the editing and verification steps.

## Supports

[Dependable change process](../axm.system.spec.md#dependable-change-process).
