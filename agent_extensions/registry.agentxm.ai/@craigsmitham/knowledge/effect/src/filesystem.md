---
type: Checklist
title: Filesystem
description: Evaluate whether file and path operations are portable, typed, containment-safe, resource-safe, and replaceable in tests.
tags: [effect, effect-v4, filesystem, path, platform, resource, testing]
status: stable
sources:
  - id: effect-filesystem
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/FileSystem.ts
    title: Effect 4.2.1 FileSystem source
  - id: effect-path
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/Path.ts
    title: Effect 4.1.0 Path source
  - id: applied-alchemy
    resource: https://github.com/alchemy-run/alchemy/blob/ba579a98ea24b41cbf77a89ec8602fe071d5e43a/examples/fly-service/src/worker.ts
    title: Alchemy FileSystem service use at ba579a9
  - id: effect-bytesize
    resource: https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/ByteSize.ts
    title: Effect 4.1.0 ByteSize source
  - id: effect-filesystem-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FileSystem.test.ts
    title: Effect 4.2.1 derived glob regression tests
  - id: effect-platform
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PlatformError.ts
    title: Effect 4.2.1 Platform error tags
  - id: effect-filter
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PathFilter.ts
    title: Effect 4.2.1 PathFilter rule precedence and dotfiles
  - id: effect-ignore
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/IgnoreFile.ts
    title: Effect 4.2.1 IgnoreFile syntax and parse errors
generated: { by: codex/gpt-6, at: 2026-12-12T03:22:44Z }
---

# Filesystem

- [ ] Depend on Effect's `FileSystem` and `Path` services in portable logic;
  provide the Node, Bun, or other platform implementation at the edge.
- [ ] Reject rooted inputs and lexical traversal with `Path.resolveWithin`
  when resolving untrusted relative paths beneath a configured
  root.[^effect-path]
- [ ] Enforce the required symlink policy separately: `resolveWithin` does not
  follow symlinks, `lstat` inspects the link itself, and `open({ noFollow: true })`
  rejects only a final-component symlink on supported platforms.[^effect-filesystem]
- [ ] Keep not-found, permission, invalid-path, and I/O errors typed until
  translation. Handle `DirectoryNotEmpty` in exhaustive `SystemErrorTag` matches
  when removing directories.[^effect-platform]
- [ ] Separate reading bytes or text from decoding the file's format so platform
  and schema failures remain distinguishable.
- [ ] Make overwrite, append, atomic replacement, durability, permissions, and
  directory-creation policy explicit for writes.
- [ ] Scope file handles, watchers, temporary files, and temporary directories
  so they close or disappear on failure and interruption.
- [ ] Test `glob(input, { root })` with ordered `PathFilter.Input` rules,
  symlinks, and skipped unreadable directories encountered during listing.
  Results use `/` relative to the root. A lone absolute pattern ignores the
  root and returns absolute paths. Include dotfiles in wildcard matches with
  `PathFilter.select(pattern, { dot: true })`.[^effect-filesystem][^effect-filter]
- [ ] Preserve `bigint` and `Option<bigint>` file metadata at storage and JSON
  boundaries; avoid lossy number coercion and account for runtime precision
  limits.[^effect-filesystem]
- [ ] Test with a controlled filesystem layer, including traversal attempts,
  symlink escapes, absent files, partial failure, cleanup, and platform-relevant
  path cases. Custom implementations include `lstat` and `readDirectoryEntries`;
  wrappers preserve both directory-listing methods, and `FileSystem.make`
  derives `glob`.[^effect-filesystem][^effect-filesystem-tests]

## Resources

When combining a selection with ignore files via `PathFilter.restrict`, test
an exception inside an excluded directory. Git keeps the directory excluded.
Docker can restore the descendant. Set the scope of each `.gitignore` and
handle the `Result` from `IgnoreFile.dockerignore`.[^effect-ignore]

- [Platform error tags](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PlatformError.ts)
- [PathFilter rule precedence and dotfiles](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PathFilter.ts)
- [IgnoreFile syntax and parse errors](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/IgnoreFile.ts)
- [Glob pattern syntax (experimental)](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Glob.ts)

- [FileSystem source](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/FileSystem.ts)
- [Path source](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/Path.ts)
- [Applied FileSystem service in Alchemy](https://github.com/alchemy-run/alchemy/blob/ba579a98ea24b41cbf77a89ec8602fe071d5e43a/examples/fly-service/src/worker.ts)
- [Byte sizes and filesystem offsets](https://github.com/Effect-TS/effect/blob/effect%404.1.0/packages/effect/src/ByteSize.ts)

[^effect-path]: Effect Path lexical containment contract.
[^effect-filesystem]: Effect FileSystem metadata and symlink contracts.

[^effect-filesystem-tests]: [Effect derived glob regression tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FileSystem.test.ts).

[^effect-platform]: Effect 4.2.1 Platform error tags.

[^effect-filter]: Effect 4.2.1 PathFilter rule precedence and dotfiles.

[^effect-ignore]: Effect 4.2.1 IgnoreFile syntax and parse errors.
