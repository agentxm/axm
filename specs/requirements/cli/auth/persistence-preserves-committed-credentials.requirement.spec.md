---
type: requirement-spec
id: cli_auth_persistence-preserves-committed-credentials
quality_attributes: [reliability]
verification:
  - name: "Platform checks in persistence-preserves-committed-credentials.test.ts"
    source: ../../../../packages/supporting/registry-access/src/credentials/persistence-preserves-committed-credentials.test.ts
---

# Credential updates preserve committed sessions

## Statement

When saving or clearing a Registry session, AXM shall preserve other Registries' committed credentials, including concurrent updates, shall leave the last committed file intact if replacement fails or is interrupted before commit, and shall refuse to overwrite credential storage it cannot read or decode.

## Applies to

**Targets:** [Registry Access](../../../../packages/supporting/registry-access/specs/registry-access.component.spec.md)

The local filesystem provides atomic same-filesystem rename.

## Supports

- [Machine automation](../../../axm.system.spec.md#machine-automation)
- [Actionable diagnostics](../../../axm.system.spec.md#actionable-diagnostics)

## Rationale

A caller needs to decide its next action from the command result without guessing from human-readable diagnostics.

### Origin

Established as `cli/auth/persistence-preserves-committed-credentials`.

## Evidence

Platform checks using example (per-change).

Independent live credential stores share a real temporary home; filesystem fault injection and interruption establish preservation at the persistence boundary.
