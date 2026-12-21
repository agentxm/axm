---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/token/credential-output-requires-explicit-mode.requirement.spec.md#credential-export-needs-an-explicit-secret-safe-output-mode"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Credential export needs an explicit, secret-safe output mode

## Statement

When axm token show is asked for JSON output, or without --plain while stdout is not an interactive terminal, AXM shall report a usage failure before resolving or refreshing any credential, and shall write no credential.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/token/credential-output-requires-explicit-mode`.

- [`apps/cli/src/root/auth/token.ts`](<../../apps/cli/src/root/auth/token.ts>)

## Evidence

Memory checks using example (per-change).

## Verification

- [Memory checks in credential-output-requires-explicit-mode.test.ts](<../../apps/cli/src/root/auth/credential-output-requires-explicit-mode.test.ts>)

## Related specifications

**Quality attribute**

- [Security](<../quality/security/security.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/token/credential-output-requires-explicit-mode.requirement.spec.md#credential-export-needs-an-explicit-secret-safe-output-mode>)
