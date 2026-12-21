---
generated_by: dotspec
type: requirement-spec-report
source: "../../specs/requirements/cli/network/offline-prohibits-network.requirement.spec.md#offline-invocations-prohibit-network-activity"
---
[AXM](<../axm.system.spec-report.md>) › [Requirements](<../axm.system.spec-report.md#requirements>)

# Offline invocations prohibit network activity

## Statement

When --offline is enabled, AXM shall prohibit invocation-initiated network requests, authentication listeners, background network work and arbitrary subprocess execution without enforced network isolation, while retaining local filesystem operations and refusing remote access requirements explicitly.

## Applies to

**Targets:** [AXM CLI](<../components/axm-cli/axm-cli.component.spec-report.md>)

## Supports

- [Safe repetition](<../goals.md#safe-repetition>)
- [Machine automation](<../goals.md#machine-automation>)

## Rationale

People retry work after interruption. A retry needs to preserve earlier success and respect any intervening change.

### Origin

Established as `cli/network/offline-prohibits-network`.

## Evidence

Platform checks using example (per-change).

The production transport and subprocess Layers run over native local files; controlled HTTP transports observe dispatch refusal.

Real CLI invocations address a controlled HTTP origin for Registry, telemetry and trace export; its independent request journal must remain empty offline and observe an online control request.

These examples do not establish separate-process or compiled-binary network silence across every command family. To close this gap, process-level scenarios independently observe network and subprocess activity for local, remote-cache, authentication and background paths.

## Verification

- [Acceptance platform checks in offline.test.ts](<../../apps/cli/src/cli-runtime/offline.test.ts>)
- [Additional process checks in offline.e2e.test.ts](<../../apps/cli-e2e/src/offline.e2e.test.ts>)

---

[View source](<../../specs/requirements/cli/network/offline-prohibits-network.requirement.spec.md#offline-invocations-prohibit-network-activity>)
