---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/workspace/knowledge/relative-links-require-compatible-native-bases.requirement.spec.md#knowledge-relative-links-require-compatible-native-instruction-bases"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Knowledge relative links require compatible native instruction bases

## Statement

When publishing Knowledge discovery through native instruction aliases, AXM shall verify that relative links have the same resolved base for every configured applicable reader, or refuse before mutation when a differing native base lacks evidenced link-resolution semantics; a populated conditional alias with unknown applicability shall not be treated as safely absent.

## Applies to

**Targets:** [Workspace Kernel](<../components/workspace-kernel/workspace-kernel.component.spec-report.md>)

## Supports

- [Agent interoperability](<../goals.md#agent-interoperability>)
- [Workspace intent fidelity](<../goals.md#workspace-intent-fidelity>)

## Rationale

Agents can read different native locations and formats. Correct behavior depends on the readers configured for this workspace.

### Origin

Established as `workspace/knowledge/relative-links-require-compatible-native-bases`.

## Evidence

Platform checks using example (per-change).

Real temporary directories and aliases expose relative-link base differences.

## Verification

- [Platform checks in relative-links-require-compatible-native-bases.test.ts](<../../packages/core/workspace-kernel/src/projection/knowledge/relative-links-require-compatible-native-bases.test.ts>)

---

[View source](<../../specs/requirements/workspace/knowledge/relative-links-require-compatible-native-bases.requirement.spec.md#knowledge-relative-links-require-compatible-native-instruction-bases>)
