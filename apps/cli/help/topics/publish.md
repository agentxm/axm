# Publishing

`axm publish` can publish an existing skill directory with `--path`, or select
extensions authored by the project workspace. Each `axm <type> publish` command
selects from the authored workspace. Authorship comes from the configured
exact `workspace` source together with the project `owner`, settings map key,
extension type, and matching manifest in that type's authored root. A canonical
directory alone does not grant publication authority.

## Existing skill directories

Supply the publisher identity and version separately from the existing source:

```bash
axm publish @acme/skills/review --path ./review --extension-version 1.0.0 --preview
axm publish @acme/skills/review --path ./review --extension-version 1.0.0
```

The directory must contain `SKILL.md`. No setup, upstream `skill.json`, or source
conversion is required. AXM retains the original body, descriptive metadata,
supporting files, executable modes, empty directories, and contained relative
links. It wraps that payload under `src/` in the archive and generates a separate
`skill.json` with the supplied publisher identity and version. The source stays
unchanged and does not become workspace-authored.

This mode requires one skill FQN, `--path`, and `--extension-version` together.
Selection filters and dependency expansion do not apply. `--version` still
reports the CLI version. Use `--registry NAME_OR_URL` to select the
Registry; publication to a remote Registry still requires its normal publisher
authorization. Preview does not upload anything.

`--path` keeps the folder's `CHANGELOG.md` in `src/`, where the Registry does
not show it.

Git's `.git` administration entry is excluded and reported in the archive
inventory. Other payload content remains subject to the normal archive safety
checks. Links outside the supplied skill directory are refused; supplying a
plugin component alone does not make its sibling resources part of that directory.

## Configured selection

With no selectors, publish selects every workspace-authored extension. `--owner`,
`--type`, and `--exclude` narrow that authored set. Explicit names, FQNs, globs,
and per-type selectors must also resolve to workspace-authored extensions.

An explicit installed Registry, Git, or local-source extension fails as
`not_authored` before AXM constructs an archive. Run `axm adopt <extension>`
when this workspace should take ownership of retained canonical content. Run
`axm fork <source> <extension>` when the result needs a separate authored
identity.

For packs, `--include-dependencies` adds only selected pack dependencies that
are also workspace-authored. External dependencies remain Registry references;
the Registry still validates their availability and version constraints.

## Existing versions

Registry releases are immutable. For each selected extension, AXM reads and
decodes the manifest, checks it against the configured identity, and looks up
the manifest version in the Registry before any other preparation. Existing-directory
publication uses the supplied identity/version envelope for this check:

| Registry state of the manifest version               | Outcome                                        |
| ---------------------------------------------------- | ---------------------------------------------- |
| Published, including yanked                          | Successful skip, reported as already published |
| Not published, at or above the highest published one | Prepared and uploaded                          |
| Not published, below the highest published one       | Conflict unless `--backfill` is supplied       |

The rule is the same for bare, filtered, and explicit selections, for the root
and every `axm <type> publish` command, and for dependencies added by
`--include-dependencies`. Naming an already-published version is a successful
skip with exit code 0. A malformed manifest or a mismatched identity still
fails.

AXM does not lint, build, validate, or review an already-published version, so
local content at that version does not affect the outcome and is never
shipped. To publish local edits from an existing directory, supply a new
`--extension-version`. For an authored workspace extension, increment its manifest
version, for example with `axm version <fqn> patch`, and publish again.

Only versions that will upload are built and validated; workspace-authored
extensions also run authoring lint. AXM prepares all of them before the first upload. A preparation failure in any of
them blocks every upload; an already-published version never causes that block. When
execution partially succeeds, run the same command again: uploaded versions are
then skipped as already published and the remaining ones upload.

## Archive

For each version that will upload, AXM constructs one deterministic ZIP archive
and computes its SRI SHA-512 digest before any upload. Configured publication
does not select installed external extensions as release inputs.

For workspace-authored extensions, the package root is the Registry archive
boundary. Default selection applies repository `.gitignore` patterns to every
path, including tracked files. Executable modes, retained empty directories,
and contained link targets are preserved. The boundaries are
deliberately different:

| Boundary                        | Meaning                                                                  |
| ------------------------------- | ------------------------------------------------------------------------ |
| Repository or workspace package | Complete authoring source retained locally                               |
| Registry archive                | Package-root files after `publish.include` / `publish.exclude` filtering |
| Canonical Registry installation | Exact contents extracted from the published archive                      |
| Agent output                    | Type-specific runtime content, usually selected from `src/`              |

Ship the resources an installed consumer needs to use the extension and follow
its documented examples. Exclude files kept solely to maintain or evaluate the
source package. A fixture used by the README walkthrough belongs in the archive.
A fixture used only by the author's CI can stay in the repository.

Use the type manifest to select Registry distribution files:

```jsonc
{
  "publish": {
    "include": ["/src/", "/dist/", "/README.md", "/CHANGELOG.md", "/LICENSE"],
    "exclude": ["*.test.ts", "*.map"],
  },
}
```

| Declaration               | Selection                                                           |
| ------------------------- | ------------------------------------------------------------------- |
| `include` omitted         | Apply repository-root, ancestor, and nested `.gitignore` files      |
| `include: []`             | Only the automatically retained type manifest                       |
| `include: ["**"]`         | All otherwise-permitted content, bypassing Git ignores              |
| Other `include` array     | Ordered allowlist; positive patterns select and `!` patterns remove |
| `exclude` omitted or `[]` | No additional exclusions                                            |
| Other `exclude` array     | Ordered exclusions; `!` restores an already selected path           |

Exclusions run after inclusion. The type manifest is automatic, so an allowlist
need not name it; a final exclusion that removes it is an error. Other required
content must survive filtered-package validation. `evals/`, `tests/`,
`fixtures/`, and `benchmarks/` have no special selection behavior.

Patterns follow case-sensitive [Git ignore grammar](https://git-scm.com/docs/gitignore):
`*` and `?` match within a path segment, brackets match character classes, `**`
can span directories, a leading `/` anchors at the rule's root, and a trailing
`/` matches directories rather than same-named files or links. Dotfiles match
normally. Backslashes escape literal leading `#` or `!` and trailing spaces;
blank lines and comments are ignored. Rules are ordered. An exclusion cannot
restore a child while its parent remains excluded: restore the parent first.
An include allowlist's negative rules can narrow a selected directory.

Authored content uses the nearest enclosing repository as its ignore boundary,
including linked worktrees and nested repositories. Outside Git, discovery
stops at the declared source directory. Nested ignore files retain their own
rule bases. Global ignores and `.git/info/exclude` never participate. Linked
`.gitignore` files are refused. Git administration entries are omitted without
traversing their contents; other subtrees are inventoried eagerly, including
excluded paths, so unreadable or unsafe source entries still refuse publication.
A retained link to content removed by selection is refused. Existing safety
checks still reject included `node_modules` and `.env` entries.

For `--path`, repeat `--include-path` and `--exclude-path` to supply the same
ordered selection policy against original source paths. For example:

```bash
axm publish @acme/skills/review --path ./review --extension-version 1.0.0 \
  --include-path '**' --exclude-path '*.map' --preview
```

The flags are available only with `--path`. Ignore rules are evaluated before
the `src/` envelope mapping; previews retain source and archive paths, and the
generated manifest omits explicit selection policy. The generated
envelope is mandatory; an upstream manifest follows ordinary source selection.
Selection affects only publication, leaving acquisition, import, fork, and projection intact.

`axm publish --preview --json` reports the complete effective archive:
included paths and sizes, excluded paths and their matching patterns,
per-pattern match counts, unmatched-pattern warnings, counts, uncompressed archive bytes,
ZIP bytes, and final integrity. Text output stays compact; add `--verbose` for
paths. Unmatched explicit manifest patterns warn without changing archive bytes. Likely
development roots without an explicit decision prompt a review but are never
automatically excluded.

The distributed type manifest omits `publish.include` and `publish.exclude`;
an emptied `publish` object is removed. Other metadata, including
`publish.visibility` and custom metadata, is preserved. The source manifest is
unchanged. The distribution manifest must be a regular file.

Every `.gitignore` entry is omitted from the archive, including nested entries
and case variants such as `.GITIGNORE`.
Explicit inclusion cannot override this boundary; local diagnostics explain
omissions and inclusion conflicts. No original-manifest backup is generated.
Preview sizes and integrity describe the sanitized archive, while detailed
selection rules and excluded paths remain in local diagnostics rather than
Registry request metadata. Publishing an installed copy uses its present files
and current configuration; the original selection rules are not recoverable.
This boundary does not scrub arbitrary content references, public source
repositories, or externally shared logs.

## Git source review

For a new upload inside a Git worktree, AXM compares the exact filtered
Registry payload with the package subtree at local Git `HEAD`. For `--path`,
comparison uses the original directory and excludes the generated envelope.
Link targets and executable modes participate in comparison. Added, modified,
or deleted archive paths mean the release would contain source state that the
current commit does not represent. `axm publish --preview --json` reports the
commit, package directory, difference count, and a bounded list of paths.

Differences excluded by `publish.include` / `publish.exclude` do not count. AXM does not inspect a
remote or upstream branch, does not require a clean repository outside the
archive boundary, and does not review a version the Registry already has.
Outside a Git worktree, publication continues without
Git source evidence. A worktree with no `HEAD` commit requires the same explicit
acceptance as a differing archive.

Apply stops before upload unless `--accept-warnings` explicitly accepts this
condition; publish offers no other approval flag. AXM checks the source
evidence and rediscovered default ignore policy immediately before upload,
and stops if source bytes or any effective policy input changed after planning.
Adding, deleting, or editing an ancestor or nested ignore file invalidates a
prepared default selection, even outside Git. Explicit includes bypass ignore
discovery and instead revalidate their declared policy and selected bytes.

AXM validates the filtered result as a complete type-specific package before
upload, and Registry ingestion repeats that validation. Ignoring the manifest,
`src/SKILL.md`, `src/<subagent-name>.md`, `src/RULE.md`, a Hook entrypoint, or a
Knowledge root fails before publication.

Archive integrity and installed content have different lifetimes. AXM verifies
downloaded Registry archive bytes before extraction. Extracted canonical files
are mutable observed materialization, so local formatter changes are drift and
are not continuously compared with the published ZIP digest.

## Verify published releases

Publish reports how the Registry acknowledged each upload. Its readback only
settles an ambiguous upload, and it adds no separate release verification
afterwards. When you want separate confirmation of what a Registry holds, run
`axm verify`. It changes no workspace or Registry state.

```bash
axm verify @acme/skills/review@1.2.0
axm verify --publish-result publish.json --json
```

Name each release as an exact reference, `@owner/<plural-type>/<name>@<version>`.
Ranges, tags, and names without a version are usage errors. Every release gets
three separate assessments:

- **Presence** — the Registry currently lists that exact version, according to
  metadata read during this invocation. A yanked version is still present, and
  its yank facts are reported. No metadata for the extension means it is absent
  or not visible to you, and the Registry does not say which.
- **Identity** — the Registry's recorded integrity equals an integrity you
  expect. This is assessed only when you supply an expectation. It does not
  establish that your expectation is correct.
- **Archive** — after a fresh admission, AXM read an archive whose bytes match
  the Registry's recorded integrity. A verified copy already in the local
  archive cache can satisfy the read. A successful read does not establish that
  the release installs or projects correctly in a workspace.

There are two ways to supply expectations. Pass `--integrity` with exactly one
exact reference. Alternatively, pass `--publish-result` with a saved
`axm publish --json` result: AXM then verifies that result's admitted
publication set, and each archive it prepared supplies an expectation. Versions
the result skipped as already published have no prepared archive, so their
identity is not assessed. A preview result works the same way. Saved before
publishing, it records the integrity that the current source produces, so
verifying it after publication compares the published release with that
source. A release the result lists more than once is verified once for all of
its listings when its entries agree, and a result whose entries for one release
disagree is an unusable publish result.

With exact references, AXM reads the Registry named by `--registry`, or the
default Registry. With `--publish-result`, it reads the Registry named by
`--registry`, or else the Registry that the result recorded. It never falls
back to the default Registry. A result that records no Registry requires
`--registry`. The result names the Registry that answered.

Exit 0 means every applicable assessment of every release is complete and
satisfied. A release that needs attention, or whose evidence is incomplete,
produces a completed result with `ok: false` and exit 1. Failures that leave
no Registry observation for any release are not a negative verdict: a usage
error, an unusable publish result, a Registry selection failure, `--offline`
with an HTTP Registry, rejected credentials, or an unreachable Registry keeps
its ordinary error and exit code.

## Rename a published extension

A Registry identifies an extension by its FQN and its releases are immutable,
so no Registry operation renames an entry. An extension confirmed as never
published needs only the local rename. A published one is released under the
new FQN at each Registry that holds the old one, and the old entry is then
deprecated in favor of the replacement.

The release history decides which Registries are in scope. When it is known,
work only at the Registries it names. When it is missing or incomplete, ask
each candidate Registry separately:

```bash
axm view @acme/skills/code-review versions --registry NAME_OR_URL
```

A miss settles that Registry only; without `--registry` the lookup reads the
default Registry. No metadata means the extension is absent or not visible to
you, so misses alone do not confirm that an extension was never published. State
which Registries remain unchecked.

Take each Registry that holds the old identity on its own. A stop or a failed
verification at one leaves that Registry pending and does not hold the others:

1. Preview the replacement and compare its visibility with the old entry's. A
   new identity establishes its own visibility, and the preview names the
   value and its source; it does not inherit the old entry's. If the two
   differ, stop before publishing unless that change was explicitly
   requested. Set `--visibility` or `publish.visibility` so the preview
   matches the old entry.

   ```bash
   axm view @acme/skills/code-review visibility --registry NAME_OR_URL
   axm publish @acme/skills/reviewer --registry NAME_OR_URL --preview --json
   ```

2. Publish the replacement the way the project releases, and keep the
   `--json` result.
3. Verify the replacement at that Registry before touching the old entry:
   its visibility, and its exact version's archive against the integrity the
   release produced. A version skipped as already published has no prepared
   archive in the publish result, so supply its expected integrity directly.

   ```bash
   axm view @acme/skills/reviewer visibility --registry NAME_OR_URL
   axm verify --publish-result publish.json
   axm verify @acme/skills/reviewer@1.0.0 --integrity SRI --registry NAME_OR_URL
   ```

4. Deprecate the old entry, then confirm its recorded reason and replacement.

   ```bash
   axm deprecate @acme/skills/code-review --reason superseded \
     --replacement @acme/skills/reviewer --registry NAME_OR_URL
   axm view @acme/skills/code-review deprecation --registry NAME_OR_URL
   ```

Until step 3 succeeds, leave the deprecation pending and record the Registry,
both identities, and what remains. Deprecation only warns: the old releases
keep resolving. A file Registry does not support deprecation.

## Where to go next

- `axm publish --help` — root selectors, filters, preview, and Registry options
- `axm <type> publish --help` — type-specific selectors and options
- `axm verify --help` — presence, intended identity, and archive evidence for exact releases
- `axm deprecate --help` — deprecation reasons, publisher message, and replacement identity
- `axm help environment` — trusted publishing setup, workflow permissions, and credential selection
- `axm help workspace-state` — desired, accepted-resolution, and observed state
- `axm help packs` — authored dependency inclusion and Registry validation
