---
type: requirement-spec
id: system_process_stable-cli-verifies-clean-package-installs
verification:
  - name: "Repository checks in stable-cli-verifies-clean-package-installs.test.ts"
    source: ../../../../scripts/stable-cli-verifies-clean-package-installs.test.ts
---

# Stable CLI verifies clean package-manager installs

## Statement

A stable CLI release shall verify that clean global npm, pnpm and Yarn Classic installations, plus a pnpm project pin and temporary npx install on a Mac, run the verified executable and report the exact release version before claiming completion.

## Applies to

**Targets:** [AXM](../../../axm.system.spec.md)

## Supports

- [Trustworthy distribution](../../../axm.system.spec.md#trustworthy-distribution)
- [Dependable change process](../../../axm.system.spec.md#dependable-change-process)

## Rationale

A maintainer needs evidence tied to the revision and artifacts being delivered before relying on a release.

### Origin

Established as `system/process/stable-cli-verifies-clean-package-installs`.

## Evidence

Repository checks using contract (per-change).

The canonical publication workflow owns clean-install verification and its completion gate.
