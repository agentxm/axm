---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/auth/persistence-preserves-committed-credentials.requirement.spec.md#credential-updates-preserve-committed-sessions"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Credential updates preserve committed sessions

## Statement

When saving or clearing a Registry session, AXM shall preserve other Registries' committed credentials, including concurrent updates, shall leave the last committed file intact if replacement fails or is interrupted before commit, and shall refuse to overwrite credential storage it cannot read or decode.

## Applies to

**Targets:** [Registry Access](<../components/registry-access/registry-access.component.spec-report.md>)

The local filesystem provides atomic same-filesystem rename.

## Supports

- [Machine automation](<../goals.md#machine-automation>)
- [Actionable diagnostics](<../goals.md#actionable-diagnostics>)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/auth/persistence-preserves-committed-credentials`.

## Evidence

Platform checks using example (per-change).

Independent live credential stores share a real temporary home; filesystem fault injection and interruption establish preservation at the persistence boundary.

## Verification

- [Platform checks in persistence-preserves-committed-credentials.test.ts](<../../packages/supporting/registry-access/src/credentials/persistence-preserves-committed-credentials.test.ts>)

## Related specifications

**Quality attribute**

- [Reliability](<../quality/reliability/reliability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/cli/auth/persistence-preserves-committed-credentials.requirement.spec.md#credential-updates-preserve-committed-sessions>)
