---
type: requirement-spec
id: cli_setup_discloses-effective-telemetry
verification:
  - name: "Platform checks in discloses-effective-telemetry.test.ts"
    source: ../../../../apps/cli/src/root/init/discloses-effective-telemetry.test.ts
---

# Initialization discloses effective telemetry before changes

## Statement

Human initialization previews and final interactive confirmation shall disclose effective all, errors-only, or off telemetry before applying workspace changes, following existing environment precedence without persisting a separate consent setting.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Workspace intent fidelity](../../../axm.system.spec.md#workspace-intent-fidelity)

## Rationale

A first setup can encounter existing choices. A new project and an established one need to be distinguishable before any changes.

### Origin

Established as `cli/setup/discloses-effective-telemetry`.

- [`system/security/telemetry-consent-and-precedence`](../../system/security/telemetry-consent-and-precedence.requirement.spec.md)

## Evidence

Platform checks using example (per-change).

The application preview runs against a real temporary workspace and the production confirmation adapter exposes its disclosure through the screen question seam.
