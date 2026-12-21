---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry-client/content-access-is-callback-scoped.requirement.spec.md#content-admission-owns-one-callback-and-all-byte-access-within-it"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Content admission owns one callback and all byte access within it

## Statement

AXM shall admit the complete exact-content set under a stable credential context before invoking its content callback, allow byte reads only for admitted identities while that callback and credential context remain active, and require fresh admission after credential refresh or for each subsequent callback without a per-archive authorization round inside the cache.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

## Supports

- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

Authors and consumers rely on a stable relationship between the named release and the content they obtain.

### Origin

Established as `registry-client/content-access-is-callback-scoped`.

## Evidence

Platform checks using contract, example (per-change).

A real filesystem cache is read through the production HTTP Registry adapter over a recording transport. The evidence covers local byte reuse and callback lifetime, not deployed policy or workspace settlement.

A compiled CLI restores ten exact identities from its real warm archive cache. The independent HTTP Registry journal records batch membership and every wire request; the controlled server does not establish deployed policy behavior.

## Verification

- [Acceptance platform checks in content-access-is-callback-scoped.test.ts](<../../packages/supporting/registry-client/src/content-access-is-callback-scoped.test.ts>)
- [Additional process checks in warm-restore-admission.e2e.test.ts](<../../apps/cli-e2e/src/warm-restore-admission.e2e.test.ts>)

---

[View source](<../../specs/requirements/registry-client/content-access-is-callback-scoped.requirement.spec.md#content-admission-owns-one-callback-and-all-byte-access-within-it>)
