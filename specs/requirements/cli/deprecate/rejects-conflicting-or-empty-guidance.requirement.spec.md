---
type: requirement-spec
id: cli_deprecate_rejects-conflicting-or-empty-guidance
verification:
  - name: "Memory checks in rejects-conflicting-or-empty-guidance.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/deprecation/rejects-conflicting-or-empty-guidance.test.ts
---

# Deprecation validates reason-specific guidance

## Statement

The deprecate command shall reject a field supplied together with its clearing flag before contacting the Registry. After observing current guidance, it shall require a replacement for superseded, prohibit one and require notes for obsolete, allow either field for unmaintained, and require notes for other before attempting a write.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/deprecate/rejects-conflicting-or-empty-guidance`.

- [`apps/cli/src/root/lifecycle/command.ts`](../../../../apps/cli/src/root/lifecycle/command.ts)

- `apps/cli/src/root/lifecycle/command.test.ts`

## Evidence

Memory checks using example (per-change).
