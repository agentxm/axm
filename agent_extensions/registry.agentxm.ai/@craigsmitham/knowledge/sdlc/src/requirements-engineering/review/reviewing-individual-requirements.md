---
type: Checklist
title: Reviewing individual requirements
description: Provides a risk-sensitive review of one requirement's authority, content, quality, relationships, and assessment basis. Use when a single requirement is reviewed before it is accepted, changed, or relied on.
tags: [review, requirement-quality, verification, validation, checklist, requirements-engineering]
status: stable
generated: { by: codex/gpt-6, at: 2026-11-11T20:13:01Z }
---

# Reviewing individual requirements

Scale review depth to consequence, novelty, ambiguity, and change cost. Check
the record, not just the sentence.

- [ ] The [content contract](../authoring/requirement-content-contract.md) is
      satisfied: identity and authority, sources, bounded obligation, terms and
      scope, relationships, assessment basis, and history are recoverable.
- [ ] The [individual quality characteristics](../foundations/iso-iec-ieee-29148-requirement-quality.md#characteristics-of-an-individual-requirement)
      are assessed for the applicable obligation and audience.
- [ ] Independently decidable obligations are separated without destroying an
      atomic rule or invariant; design detail has an accepted constraint basis.
- [ ] Conflicts, assumptions, and unresolved decisions remain visible.
- [ ] Verification can distinguish satisfaction from failure, and validation
      supports stakeholder need and intended use; neither creates acceptance.

Record findings with severity, location, evidence, and the decision needed.
Review does not itself accept a candidate or approve a change unless the local
policy grants the reviewer that authority.

## Worked continuation