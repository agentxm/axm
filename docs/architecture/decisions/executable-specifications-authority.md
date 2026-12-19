---
type: Decision
status: stable
description: Executable specifications are the sole local authority for accepted AXM requirements; documentation retains explanation without owning obligations.
depends-on:
  - ../../../contributing/guides/executable-specifications.md
  - ./colocated-specifications.md
---

# Executable specifications own AXM requirements

## Decision

Executable specification source — the `*.spec.ts` files that live beside the
source they govern — is the sole local source of truth for every accepted AXM
requirement across the shared review lens — functional, quality, constraint, external-conformance, human-factors,
and process. Specification execution supplies evidence;
it never changes the specification. Human review accepts specification
additions, revisions, and retirements as requirements decisions.

No Markdown document, decision record, issue, schema, report, ordinary test,
or implementation artifact owns or duplicates a local AXM requirement.
Documentation explains architecture, decisions, rationale, and procedures, and
links specification identities rather than restating normative expectations.
Externally owned standards and schemas remain authoritative for their own
definitions; a specification owns AXM's local adoption, applicability, and
deviations.

The dotspec sources (`specs/`, `<project>/specs/`) and their generated
`specification/` reports are a placeholder for a future migration of functional
specifications. They do not yet own requirements or boundaries: `*.spec.ts`
remains the requirements authority, and the
[package architecture](../package-architecture.md) owns package and component
boundaries.

## Context

Before this decision, requirements authority was split among prose records,
architecture documentation, and behavior tests. The
[Specification contract](../../../contributing/guides/executable-specifications.md) defines the model this
decision ratifies. Maintainer acceptance of the specification corpus is the
authority for this record.

## Dispositions

Each retired authority class has one named destination:

| Former owner                      | Destination                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Normative statements in prose     | Executable specifications; prose keeps explanation and links specification identities                 |
| Architecture decisions            | `architecture/decisions/` records; each enforceable consequence is a specification                    |
| Package-oriented functional tests | Product-shaped specifications; remaining tests are classified internal, tooling, or boundary evidence |
| Execution results                 | CI, JUnit, Allure, and the generated specification catalog                                            |

Where a requirement lives is not part of this decision. A specification is
located beside the source it governs and addressed by a stable identity
independent of that path
([Colocated specifications](colocated-specifications.md)).

## Consequences

- Changing a normative expectation is a specification change reviewed as a
  requirements decision, not routine test maintenance.
- Implementation-scoped work treats `*.spec.ts` files as read-only wherever
  they live; a change touching both specifications and implementation is
  reviewed as a requirements change.
- A failing specification identifies disagreement between required and
  realized behavior; it never weakens the requirement.
- Completeness is judged against independent product inventories, never
  against the set of specifications that happen to exist.
- Requirements review walks the product-goal registry in
  `specifications/product-goals.ts`; a lapsed goal makes its specifications
  retirement candidates through the same reviewed diff that would add one.

## Reconsideration

Reconsider at public launch, when an external compatibility or support
commitment requires a differently governed requirements record, or when
specification review demonstrably fails to catch a consequential behavioral
regression that a separate requirements corpus would have caught.
