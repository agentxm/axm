---
type: Architecture
status: stable
description: How pack commands edit authored dependency intent without becoming recovery commands.
depends-on:
  - ./overview.md
  - ../workspace/overview.md
  - ../workspace/invariants.md
---

# Packs

Pack commands manage authored bundle intent. A pack groups extension
dependencies without erasing their identities. [Pack architecture](../extensions/packs.md)
owns dependency, reachability, and realization semantics.

## Responsibilities

`packs add` is a narrow authored-manifest add-or-update operation. It selects
versioned extensions the workspace already manages, by full identity or by an
unambiguous name or name pattern, and refuses an ambiguous or unmatched
selection without editing the pack. The command takes no version constraint:
each selected member is recorded under its fully qualified name with a lower
bound at its accepted installed version, or at its manifest version when the
member is workspace authored.

`packs remove` removes an authored dependency declaration. Both commands edit
authored intent only. Direct editing of an authored pack manifest remains a
supported equivalent way to express that intent.

The pack selector may be its configured local name or a unique configured pack
FQN. AXM resolves either form back to the configured local row before editing.
Unknown FQNs, non-pack FQNs, and FQNs shared by multiple configured rows fail
with recovery through the local selector.

Empty authored packs are valid workspace content. The publish gate separately
decides whether a pack is eligible for distribution.

## Non-responsibilities

Pack authoring commands do not define pack reachability, install, update,
reinstall, repair, or remove the dependency's realized workspace state merely
because they can reach its manifest. Lifecycle commands and sync own those
transitions.

Pack commands do not use replacement, empty-pack, or dependency-breaking flags
to bypass authored intent, reachability, accepted-lock, or publication
requirements.

## Specifications

Pack obligations live with the `cli/packs/*` specifications — authored pack
membership growth (`cli/packs/new/records-workspace-authorship`,
`cli/packs/add/records-member-as-pack-dependency`) and pack-route
reachability (`cli/uninstall/removes-direct-route-and-recomputes-reachability`).
The [specification catalog](../../../specifications/catalog.md) resolves each
identity to its owning project and file.
