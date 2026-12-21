---
__default__: major
---

AXM now records requirements in dotspec. The experimental
`@agentxm/specification-metadata` package leaves the release cohort.

If you use that package, keep your existing published version while migrating.
Move goals and requirement statements into dotspec, preserving their identities
and lineage. Keep the examples as ordinary tests and replace execution bindings
with native `verification` links to those tests. Build and check the reports,
run the tests, then remove the metadata imports and dependency.
