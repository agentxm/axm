---
type: component-spec
specifications:
  - name: Hook binding semantics, resolution and evidence thresholds
    defines: rules
    source: ../../../../docs/architecture/extensions/hooks.md#behavioral-contracts-and-protocol-versions
    verification:
      - name: Check handler protocol wire examples independently of native host delivery
        source: ../../workspace-features/src/authoring/hooks/handler-protocol.test.ts
---

# Extension Model

## Description

Give extensions, packages, versions and agent capabilities a consistent identity across authoring, distribution and installation.

## Part of

[AXM](../../../../specs/axm.system.spec.md)
