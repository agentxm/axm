---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/unyank/requires-an-exact-version.requirement.spec.md#unyank-restores-only-the-explicitly-identified-version"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Unyank restores only the explicitly identified version

## Statement

The unyank command shall require an exact semantic version, request restoration only for that version, and report restoration only after the Registry acknowledges the request.

## Applies to

**Targets:** [Workspace Features](<../components/workspace-features/workspace-features.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/unyank/requires-an-exact-version`.

- [`apps/cli/src/root/lifecycle/command.ts`](<../../apps/cli/src/root/lifecycle/command.ts>)

- `apps/cli/src/root/lifecycle/command.test.ts`

## Evidence

Memory checks using example, contract (per-change).

## Verification

- [Memory checks in unyank-requires-an-exact-version.test.ts](<../../packages/core/workspace-features/src/publishing/yank/unyank-requires-an-exact-version.test.ts>)

---

[View source](<../../specs/requirements/cli/unyank/requires-an-exact-version.requirement.spec.md#unyank-restores-only-the-explicitly-identified-version>)
