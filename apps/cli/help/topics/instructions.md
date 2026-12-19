# Instruction files

Instruction-file management is a root workspace capability. AXM keeps one
canonical source, such as `AGENTS.md`, available through the filenames required
by configured coding agents. It is useful independently of whether the
workspace installs Rule extensions.

Use `axm instructions status` to inspect the effective configuration and target
health. Use `axm instructions enable` and `axm instructions disable` to change
the capability. These commands live only under `axm instructions`; `axm rules`
manages Rule extensions and has no instruction-file commands.

## Configuration

The top-level `instructionFiles` setting owns the choice:

```jsonc
{
  "agents": ["claude-code", "codex", "gemini-cli"],
  "instructionFiles": {
    "fileName": "AGENTS.md",
    "gitignoreAliases": true,
  },
}
```

The supported forms are:

- absent — the workspace has not configured instruction-file management, as
  after an unattended first install; `axm init` settles the choice;
- `false` — propagation is explicitly disabled; or
- `{ fileName?, gitignoreAliases? }` — propagation is enabled with optional
  source and alias-ignore preferences.

AXM does not read `rulesConfig.instructions` and does not migrate that old
shape. Correct unsupported settings directly before continuing.

## Commands

All commands accept `--scope project` (default) or `--scope user`:

- `axm instructions status` — show the source, target, mechanism, health, and
  ownership for each configured agent and propagation root, followed by any
  AXM-owned alias the current configuration no longer needs.
- `axm instructions enable [--file AGENTS.md]
[--gitignore|--no-gitignore]` — enable propagation and reconcile owned
  aliases and `.gitignore`. Add `--preview` to inspect the plan,
  `--replace-unrecorded` to replace an alias file AXM never wrote, and
  `--discard-modified` to delete a superseded alias copy you edited.
- `axm instructions disable` — remove current AXM-owned aliases and the managed
  `.gitignore` block while preserving the canonical source and authored prose,
  then set `instructionFiles: false`. Add `--preview` to inspect the plan and
  `--discard-modified` to delete alias copies you edited.
- `axm instructions adopt <rules|knowledge>` — record an existing region in the
  planned instruction file as current without replacing it. Add `--preview` to
  inspect the record without writing.

## Propagation

Each coding agent declares how it consumes instructions. AXM selects the
mechanism automatically:

- Agents that read the canonical filename directly need no alias.
- Agents with their own filename receive an AXM-owned symlink, with a supported
  copy fallback where symlinks are unavailable.
- Unsupported native conventions are reported without a guessed target.

AXM also walks nested directories. A subdirectory containing the configured
canonical filename becomes an additional propagation root. Agent configuration
directories such as `.junie` are never roots; directory symlinks, nested Git
repositories, registered worktrees, and nested AXM workspaces are never
entered. Extension source directories are package content, not instruction
scopes, so AXM also never enters a directory named `agent_extensions` or named
for an extension type, such as `skills`, `knowledge`, or `packs`, nor build and
tool directories such as `node_modules` and `dist`.

## Antigravity instruction files

Both the App and CLI read standalone `AGENTS.md` and `GEMINI.md` files from
the workspace or launch folder up to the repository root, including the
`.agents` folder at each level. Opening a file below that folder does not
activate descendant instructions. Both clients also read global files with
either name in `~/.gemini` and `~/.gemini/config`. AXM manages regions in the
configured instruction file. Write native modular rules separately.

Antigravity truncates each file after 24,000 UTF-8 bytes. Run
`axm instructions status` or `axm lint` to check the complete file,
including authored text and managed regions. AXM counts the bodies of
direct, readable `@[label](path)` includes within the workspace. If it cannot
resolve an include safely or encounters a nested include, check the expanded
size in the client. AXM warns without shortening the file.

## Contributed regions

Enabled extension capabilities may contribute independently managed content:

- Rules contribute ordered behavior guidance.
- Knowledge contributes a compact discovery table for enabled bundles admitted
  by the Knowledge-wide switch and each bundle's manifest/workspace policy.

Each region remains owned by its contributor. Global instruction-file
management owns propagation and aliases; it does not own those extensions or
the surrounding authored prose.

Top-level instruction management is the outer gate. It does not replace the
Knowledge-specific precedence or affect enabled Concepts; see `axm help
knowledge` for per-bundle `instructionEntry` behavior.

### Recording an existing region

A Rules or Knowledge region in the planned instruction file is AXM's to write
because your settings plan that file; no inline proof is needed. When the
lockfile has no row for the region, for example after it was deleted, the next
sync rewrites the region once. To keep the current bytes instead, inspect the
body, then record it:

```bash
axm instructions adopt knowledge --preview
axm instructions adopt knowledge
axm sync --preview
```

Adoption records the region's current generation and bytes in `axm.lock`.
It changes no file, settings, or accepted resolution. It refuses an absent or
malformed region and bytes that change after planning. A later input change
still replaces the region.

## Alias `.gitignore` entries

`gitignoreAliases` controls the managed block between the
`# axm:instruction-aliases` and `# /axm:instruction-aliases` fences. The
canonical source named by `fileName` is never ignored.

- `true` (default) manages one exact workspace-relative ignore entry for each
  propagated alias target at every discovered instruction root. It does not
  reserve the alias filename elsewhere in the workspace.
- `false` omits managed alias-ignore entries.

## Diagnosis and reconciliation

Use `axm lint` for missing sources, drifted AXM-owned targets, unowned files at
target paths, stale AXM-owned aliases, unsupported agent conventions, stale
managed `.gitignore` blocks, and tracked aliases covered by managed ignore
patterns. The tracked-alias finding names `gitignoreAliases: false` as the
reconciling setting. Use `axm sync --preview` to inspect reconciliation, then
`axm sync` to restore configured state.

A symlink that resolves to the canonical source proves an alias is AXM's. A
copied alias carries no marker: it is AXM's when `axm.lock` records it, or
when its bytes equal the copy AXM would write, which AXM then records. Anything
else at a target path is an unowned collision: `axm instructions status` reports
it as `unowned`, `axm lint` names it, and reconciliation refuses until you move
it aside or rerun with `--replace-unrecorded`. A recorded copy AXM would remove
is removed only while its bytes match what AXM wrote; an edited copy is kept and
reported unless you pass `--discard-modified`. An AXM-owned alias left behind by a
removed propagation root, a removed agent, or a changed canonical filename is
`stale`: `axm sync` removes it before rewriting the `.gitignore` block, and
`axm sync --preview` names every file it would remove.

A missing, drifted, or stale AXM-owned target is determined by its canonical
source and configuration, so `axm lint --fix` restores or removes just those
targets through the same reconciliation `axm sync` performs — refusing first,
exactly as `axm sync` does, when any target path holds a file AXM does not own.
A missing source is not determined — it needs an authoring decision, and
`--fix` leaves it alone.

Transitions fail closed when an alias or managed region is unowned or
ambiguous. Settings and files remain unchanged; there is no generic force flag.
For generated document targets, AXM derives currency from ownership and
generation provenance and leaves the body alone while authoritative inputs are
unchanged. AXM emits no formatter directives.

## Where to go next

- `axm instructions --help` — command flags and examples
- `axm help settings` — the `instructionFiles` settings shape
- `axm help rules` — installable Rule contributions
- `axm help knowledge` — Knowledge discovery contributions
- `axm help workspace-state` — desired, accepted, and observed state
