---
type: requirement-spec
id: cli_network_offline-prohibits-network
verification:
  - name: "Acceptance platform checks in offline.test.ts"
    source: ../../../../apps/cli/src/cli-runtime/offline.test.ts
  - name: "Additional process checks in offline.e2e.test.ts"
    source: ../../../../apps/cli-e2e/src/offline.e2e.test.ts
---

# Offline invocations prohibit network activity

## Statement

When --offline is enabled, AXM shall prohibit invocation-initiated network requests, authentication listeners, background network work and arbitrary subprocess execution without enforced network isolation, while retaining local filesystem operations and refusing remote access requirements explicitly.

## Applies to

**Targets:** [AXM CLI](../../../../apps/cli/specs/axm-cli.component.spec.md)

## Supports

- [Safe repetition](../../../axm.system.spec.md#safe-repetition)
- [Machine automation](../../../axm.system.spec.md#machine-automation)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/network/offline-prohibits-network`.

## Evidence

Platform checks using example (per-change).

The production transport and subprocess Layers run over native local files; controlled HTTP transports observe dispatch refusal.

Real CLI invocations address a controlled HTTP origin for Registry, telemetry and trace export; its independent request journal must remain empty offline and observe an online control request.

These examples do not establish separate-process or compiled-binary network silence across every command family. To close this gap, process-level scenarios independently observe network and subprocess activity for local, remote-cache, authentication and background paths.
