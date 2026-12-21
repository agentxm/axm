---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/registry/local-publication-coordinates-owners.requirement.spec.md#local-publication-coordinates-owners-and-releases-cancelled-waits"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Local publication coordinates owners and releases cancelled waits

## Statement

AXM shall serialize publications to the same local Registry extension across independently created clients and processes, allow unrelated extensions to proceed, release a cancelled wait without modifying the current owner's lock or committed publication, and allow subsequent publication after the owner releases the lock. An aged live owner shall retain its lock; recovery and release shall preserve replacement owners and report operational storage failures.

## Applies to

**Targets:** [Registry Client](<../components/registry-client/registry-client.component.spec-report.md>)

The local filesystem provides atomic exclusive hard links within the Registry directory.

Publishers reporting the same hostname share one PID namespace and cooperate with the publication lock protocol; lock files are not concurrently replaced by external manual operations.

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Trustworthy distribution](<../goals.md#trustworthy-distribution>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `registry/local-publication-coordinates-owners`.

## Evidence

A real CLI publisher waits on a native lock owned by the live test process. SIGINT must exit after cleaning only the waiting publisher's staged state, preserve the owner's bytes and existing publication, and permit a later invocation after release.

Platform checks using example, contract (per-change).

Independent public local Registry clients publish to native temporary storage. A controlled index-read boundary holds a real filesystem lock while another client is interrupted; byte readback and later publications establish ownership and recovery. Process evidence also delivers SIGINT to the CLI while it waits for a live owner's lock.

## Verification

- [Acceptance platform checks in local-publication-coordinates-owners.test.ts](<../../packages/supporting/registry-client/src/local-publication-coordinates-owners.test.ts>)
- [Additional process checks in publication-lock-interruption.e2e.test.ts](<../../apps/cli-e2e/src/publication-lock-interruption.e2e.test.ts>)

## Related specifications

**Quality attribute**

- [Reliability](<../quality/reliability/reliability.quality-attribute.spec-report.md>)

---

[View source](<../../specs/requirements/registry/local-publication-coordinates-owners.requirement.spec.md#local-publication-coordinates-owners-and-releases-cancelled-waits>)
