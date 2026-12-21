---
type: requirement-spec
id: cli_publish_requires-a-signed-in-person
verification:
  - name: "Platform checks in publishing-requires-a-signed-in-person.test.ts"
    source: ../../../../packages/core/workspace-features/src/publishing/authorization/publishing-requires-a-signed-in-person.test.ts
---

# Publishing is a write the publisher makes as themselves

## Statement

AXM shall publish with the credential the invocation already holds — binding each archive upload to its previewed publication-set-v2 candidate through that credential, with the condition, publication-set digest, descriptor digest and resolved visibility, and reporting the Registry's acknowledged outcome — and, with no credential, shall report that the person is signed out, offer sign-in, dispatch no upload and create no server state.

## Applies to

**Targets:** [Workspace Features](../../../../packages/core/workspace-features/specs/workspace-features.component.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)

## Rationale

A released version carries a durable identity. A publisher needs to distinguish what will leave the workspace, under whose authority, and which revisions the Registry accepted.

### Origin

Established as `cli/publish/requires-a-signed-in-person`.

- `AgentXM Registry API 0.1.0`

- [`apps/cli/src/root/publish/command.test.ts`](../../../../apps/cli/src/root/publish/command.test.ts)
- Supersedes `cli/publish/uploads-the-reviewed-publication-set`.

## Evidence

Platform checks using example, contract (per-change).

Production workspace services execute over native temporary files and directories; the default examples observe their state and outcomes without a separate CLI process.
