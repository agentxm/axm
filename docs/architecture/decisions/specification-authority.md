---
type: Decision
status: stable
description: Why product commitments live in dotspec and executable evidence stays with the code it exercises.
depends-on:
  - ../../../contributing/guides/specifications.md
---

# Specification authority

The [acceptance rule](../../../specs/rules/acceptance.rule.spec.md) records how
maintainers change a decision. The [AXM system specification](../../../specification/axm.system.spec-report.md)
links to accepted requirements and engineering intent. Tests remain in the
projects that exercise the behavior. Changing how a test runs can leave the
product obligation intact. A change to a promise needs review even if an
existing test still passes.

The previous approach joined intent, selection and results through a shared
metadata library and a generated inventory. That forced a team reviewing a
product decision to understand its test runner and made declarations harder
to discover across packages. Dotspec can name each declaration, link its
procedure and generate a route from the user need to the requirement.
A native contract can remain in the format its producers and consumers use.

This decision supersedes the former
[test-based requirements authority](https://github.com/agentxm/axm/blob/35ddcd57cc2cabdb34502ccac3b68e519ce7ba44/docs/architecture/decisions/executable-specifications-authority.md),
[colocation scheme](https://github.com/agentxm/axm/blob/35ddcd57cc2cabdb34502ccac3b68e519ce7ba44/docs/architecture/decisions/colocated-specifications.md)
and [metadata contract](https://github.com/agentxm/axm/blob/35ddcd57cc2cabdb34502ccac3b68e519ce7ba44/docs/architecture/decisions/shared-specification-contract.md).
Review it if contributors can no longer locate an accepted decision, trace its
predecessors or identify which evidence a proposed change affects.
