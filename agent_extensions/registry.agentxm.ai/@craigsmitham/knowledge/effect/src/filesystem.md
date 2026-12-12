---
type: Checklist
title: Filesystem
description: Evaluate whether file and path operations are portable, typed, containment-safe, resource-safe, and replaceable in tests.
tags: [effect, effect-v4, filesystem, path, platform, resource, testing, glob, ignore, symlink, containment, byte-size]
status: stable
sources:
  - id: effect-path
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Path.ts
    title: Effect 4.2.1 Path source
  - id: applied-alchemy
    resource: https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/sql/src/SqlFile.ts
    title: Alchemy migration discovery at 7a86cce (Effect 4.2.0)
  - id: effect-filesystem
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/FileSystem.ts
    title: Effect 4.2.1 FileSystem source
  - id: effect-platform
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PlatformError.ts
    title: Effect 4.2.1 Platform error tags
  - id: effect-filesystem-tests
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FileSystem.test.ts
    title: Effect 4.2.1 derived glob regression tests
  - id: effect-filter
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PathFilter.ts
    title: Effect 4.2.1 PathFilter rule precedence and dotfiles
  - id: effect-ignore
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/IgnoreFile.ts
    title: Effect 4.2.1 IgnoreFile syntax and parse errors
  - id: effect-glob
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Glob.ts
    title: Effect 4.2.1 experimental glob patterns
  - id: effect-bytesize
    resource: https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ByteSize.ts
    title: Effect 4.2.1 ByteSize source
generated: { by: codex/gpt-6, at: 2026-12-12T13:59:07Z }
---

# Filesystem

- [ ] Obtain `FileSystem` and `Path` from the environment. Choose a `Path` layer
  for the target path syntax. Core `Path.layer` uses POSIX rules even on
  Windows.[^effect-path][^applied-alchemy]
- [ ] Check `Path.resolveWithin(root, input)` for `Option.none()` on rooted
  paths and lexical escapes. It accepts the root itself. Check separately if
  the operation requires a strict descendant.[^effect-path]
- [ ] Enforce the symlink policy along the whole path. `resolveWithin` is lexical,
  `lstat` inspects the link itself and `open` with `noFollow: true` rejects
  only a final-component symlink on supported platforms.[^effect-filesystem]
- [ ] Preserve the reason for a `PlatformError` until translation. Distinguish
  missing files, permissions, bad arguments and I/O failures. Include
  `DirectoryNotEmpty` in exhaustive `SystemErrorTag` matches.[^effect-platform]
- [ ] Distinguish I/O, text decoding and format errors. When invalid UTF-8
  must fail, decode bytes explicitly. The `readFileString` derived by
  `FileSystem.make` uses a nonfatal decoder.[^effect-filesystem]
- [ ] Verify overwrite, append, atomic replacement, durability, permissions and
  directory creation against the write operation's requirements.[^effect-filesystem]
- [ ] Scope file handles, watchers and temporary paths so cleanup survives
  interruption. Use `makeTempFileScoped` or `makeTempDirectoryScoped` when
  deletion belongs to that scope.[^effect-filesystem]
- [ ] Check `glob(input, { root })` with symlinks and unreadable directories.
  A lone absolute pattern bypasses `root`. Relative matches use `/`. Missing
  roots return no matches and listing can skip unreadable subdirectories,
  which matters for exhaustive scans.[^effect-filesystem][^effect-filesystem-tests]
- [ ] Test ordered filters, dotfiles and exceptions below excluded directories.
  Use `PathFilter.select(pattern, { dot: true })` for wildcard dotfile matches.
  With `PathFilter.restrict`, a Git exclusion blocks descendants but a Docker
  exception can restore one. Scope nested `.gitignore` rules and handle the
  `Result` from `IgnoreFile.dockerignore`.[^effect-filter][^effect-ignore][^effect-glob]
- [ ] Preserve exact byte sizes and `bigint` metadata, including optional
  identifiers, when encoding for storage or JSON. Account for precision
  already lost by the runtime.[^effect-filesystem][^effect-bytesize]

Test traversal, partial failure and cleanup with a controlled filesystem.
Custom implementations of `FileSystem.make` supply `lstat`, `readDirectory` and
`readDirectoryEntries` so the derived operations have the methods they
need.[^effect-filesystem]

[^effect-path]: [Effect 4.2.1 Path source](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Path.ts).

[^applied-alchemy]: [Alchemy migration discovery at 7a86cce (Effect 4.2.0)](https://github.com/alchemy-run/alchemy/blob/7a86cceafbaecf9837326e7d4c06f10772e851fc/packages/sql/src/SqlFile.ts).

[^effect-filesystem]: [Effect 4.2.1 FileSystem source](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/FileSystem.ts).

[^effect-platform]: [Effect 4.2.1 Platform error tags](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PlatformError.ts).

[^effect-filesystem-tests]: [Effect 4.2.1 derived glob regression tests](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/test/FileSystem.test.ts).

[^effect-filter]: [Effect 4.2.1 PathFilter rule precedence and dotfiles](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/PathFilter.ts).

[^effect-ignore]: [Effect 4.2.1 IgnoreFile syntax and parse errors](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/IgnoreFile.ts).

[^effect-glob]: [Effect 4.2.1 experimental glob patterns](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/Glob.ts).

[^effect-bytesize]: [Effect 4.2.1 ByteSize source](https://github.com/Effect-TS/effect/blob/effect%404.2.1/packages/effect/src/ByteSize.ts).
