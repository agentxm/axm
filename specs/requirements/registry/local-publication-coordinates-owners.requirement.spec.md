---
type: requirement-spec
id: registry_local-publication-coordinates-owners
quality_attributes: [reliability]
verification:
  - name: "Acceptance platform checks in local-publication-coordinates-owners.test.ts"
    source: ../../../packages/supporting/registry-client/src/local-publication-coordinates-owners.test.ts
  - name: "Additional process checks in publication-lock-interruption.e2e.test.ts"
    source: ../../../apps/cli-e2e/src/publication-lock-interruption.e2e.test.ts
---

# Local publication coordinates owners and releases cancelled waits

## Statement

AXM shall serialize publications to the same local Registry extension across independently created clients and processes, allow unrelated extensions to proceed, release a cancelled wait without modifying the current owner's lock or committed publication, and allow subsequent publication after the owner releases the lock. An aged live owner shall retain its lock; recovery and release shall preserve replacement owners and report operational storage failures.

## Applies to

**Targets:** [Registry Client](../../../packages/supporting/registry-client/specs/registry-client.component.spec.md)

The local filesystem provides atomic exclusive hard links within the Registry directory.

Publishers reporting the same hostname share one PID namespace and cooperate with the publication lock protocol; lock files are not concurrently replaced by external manual operations.

## Supports

- [Safe repetition](../../axm.system.spec.md#safe-repetition)
- [Trustworthy distribution](../../axm.system.spec.md#trustworthy-distribution)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `registry/local-publication-coordinates-owners`.

## Evidence

A real CLI publisher waits on a native lock owned by the live test process. SIGINT must exit after cleaning only the waiting publisher's staged state, preserve the owner's bytes and existing publication, and permit a later invocation after release.

Platform checks using example, contract (per-change).

Independent public local Registry clients publish to native temporary storage. A controlled index-read boundary holds a real filesystem lock while another client is interrupted; byte readback and later publications establish ownership and recovery. Process evidence also delivers SIGINT to the CLI while it waits for a live owner's lock.
