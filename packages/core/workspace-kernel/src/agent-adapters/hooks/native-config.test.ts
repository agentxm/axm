import { CurrentWorkObserver } from "@agentxm/host-primitives/work-observation";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Result from "effect/Result";
import type * as Scope from "effect/Scope";
import { makeRecordingNativeWriteAuthority } from "../testing.js";
import type { HookNativeDeclaration } from "./managed-groups.js";
import { reconcileNativeHookConfig, type NativeHookConfigArgs } from "./native-config.js";

const foreignGroup = { hooks: [{ type: "command", command: "node /opt/foreign/handler.js" }] };

const ownerGroup = (owner: HookNativeDeclaration) => ({
  hooks: [{ type: "command", command: `node '${owner.root}/src/handler.js'` }],
});

const settings = (hooks: Readonly<Record<string, unknown>>) =>
  `${JSON.stringify({ hooks }, null, 2)}\n`;

/** A real `.claude/settings.json` under a temporary workspace. */
const makeFixture = Effect.gen(function* () {
  const base = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* base.realPath(yield* base.makeTempDirectoryScoped());
  const file = path.join(root, ".claude", "settings.json");
  yield* base.makeDirectory(path.dirname(file), { recursive: true });
  const owner = (name: string): HookNativeDeclaration => ({
    name,
    ref: `@test/hooks/${name}`,
    scope: "project",
    root: path.join(root, "hooks", name),
  });
  const args = (
    overrides: Pick<NativeHookConfigArgs, "rendered" | "declarations"> &
      Partial<NativeHookConfigArgs>,
  ): NativeHookConfigArgs => ({
    workspaceRoot: root,
    ownerRoot: root,
    nativeDirectoryInputs: { skillsDirectoryOverrides: {} },
    scope: "project",
    path: file,
    aliases: [file],
    consumers: ["claude-code"],
    configuredAgentIds: ["claude-code"],
    settingsKey: "hooks",
    format: "json",
    ...overrides,
  });
  const write = (content: string) => base.writeFileString(file, content);
  const contents = base.readFileString(file);
  return { root, file, owner, args, write, contents, base };
});

const scoped = <A, E>(
  effect: Effect.Effect<A, E, FileSystem.FileSystem | Path.Path | Scope.Scope>,
) => effect.pipe(Effect.scoped, Effect.provide(NodeServices.layer));

const ownerPair = Effect.gen(function* () {
  const fixture = yield* makeFixture;
  const audit = fixture.owner("audit");
  const build = fixture.owner("build");
  const a = ownerGroup(audit);
  const b = ownerGroup(build);
  const authority = yield* makeRecordingNativeWriteAuthority;
  const observe = (raw: string, overrides: Partial<NativeHookConfigArgs> = {}) => {
    const args = fixture.args({
      declarations: [audit, build],
      rendered: { PreToolUse: [a, b] },
      dryRun: true,
      ...overrides,
    });
    return fixture
      .write(raw)
      .pipe(Effect.andThen(reconcileNativeHookConfig(args)), Effect.provide(authority.layer));
  };
  return { a, b, observe, contents: fixture.contents };
});

describe("native Hook configuration runs", () => {
  it.effect.each([
    { matcher: false, version: false, current: ["audit", "build"] },
    { matcher: true, version: false, current: ["audit"] },
    { matcher: false, version: true, current: [] },
  ])(
    "skips redundant renders with changed matcher $matcher and missing version $version",
    ({ matcher, version, current }) =>
      scoped(
        Effect.gen(function* () {
          const { a, b, observe, contents } = yield* ownerPair;
          const raw = settings({
            PreToolUse: [a, foreignGroup, matcher ? { ...b, matcher: "Read" } : b],
          });
          let emptyRenders = 0;
          const result = yield* observe(raw, version ? { configVersion: 1 } : {}).pipe(
            Effect.provideService(CurrentWorkObserver, {
              detailSelected: () => false,
              record: ({ kind, attributes }) => {
                if (kind === "axm.render.native" && attributes["axm.work.count"] === 0)
                  emptyRenders++;
              },
            }),
          );
          expect(result.changed).toBe(matcher || version);
          expect(result.observedNames).toEqual(current);
          expect(yield* contents).toBe(raw);
          expect(emptyRenders).toBe(result.changed ? 0 : 1);
        }),
      ),
  );

  it.effect("refuses duplicates exposed by selecting one owner from shared groups", () =>
    scoped(
      Effect.gen(function* () {
        const { a, b, observe } = yield* ownerPair;
        const rendered = { PreToolUse: [a, { hooks: [...a.hooks, ...b.hooks] }] };
        const failure = yield* observe(settings(rendered), { rendered }).pipe(Effect.flip);
        expect(failure).toMatchObject({
          _tag: "HookConfigInvalid",
          detail: "Duplicate Hook registration for PreToolUse",
        });
      }),
    ),
  );

  it.effect("checks owner edits even when duplicate event keys hide the combined edit", () =>
    scoped(
      Effect.gen(function* () {
        const { a, b, observe } = yield* ownerPair;
        // The parser reads the last occurrence and the editor addresses the first.
        const raw = settings({ PreToolUse: [a, b], other: [b, { ...a, matcher: "Read" }] }).replace(
          '"other"',
          '"PreToolUse"',
        );
        expect(yield* observe(raw)).toMatchObject({ changed: false, observedNames: ["build"] });
      }),
    ),
  );

  it.effect.each([true, false])(
    "each Hook source checks overlap without reopening the admitted native target in dry run %s",
    (dryRun) =>
      scoped(
        Effect.gen(function* () {
          const f = yield* makeFixture;
          const owners = [f.owner("audit"), f.owner("build")];
          for (const owner of owners) yield* f.base.makeDirectory(owner.root, { recursive: true });
          yield* f.write(settings({}));
          const observe = (declarations: ReadonlyArray<HookNativeDeclaration>) =>
            Effect.gen(function* () {
              const probes: string[] = [];
              let reading = false;
              const port: FileSystem.FileSystem = {
                ...f.base,
                lstat: (file) =>
                  Effect.suspend(() => {
                    if (!reading) probes.push(file);
                    return f.base.lstat(file);
                  }),
                readFile: (file) =>
                  Effect.suspend(() => {
                    if (file === f.file) reading = true;
                    return f.base.readFile(file);
                  }),
                readFileString: (file, encoding) =>
                  Effect.suspend(() => {
                    if (file === f.file) reading = true;
                    return f.base.readFileString(file, encoding);
                  }),
              };
              const authority = yield* makeRecordingNativeWriteAuthority;
              yield* reconcileNativeHookConfig(f.args({ rendered: {}, declarations, dryRun })).pipe(
                Effect.provide(authority.layer),
                Effect.provideService(FileSystem.FileSystem, port),
              );
              expect(reading).toBe(true);
              return probes;
            });
          const baseline = yield* observe([]);
          const selected = yield* observe(owners);
          for (const owner of owners) expect(selected).toContain(owner.root);
          expect(selected.filter((file) => file === f.file)).toEqual(
            baseline.filter((file) => file === f.file),
          );
        }),
      ),
  );

  it.effect("refuses a later declaration whose root contains the target before any write", () =>
    scoped(
      Effect.gen(function* () {
        const fixture = yield* makeFixture;
        const audit = fixture.owner("audit");
        const raw = settings({ PreToolUse: [foreignGroup] });
        yield* fixture.write(raw);
        // Only the second declaration overlaps; the first one passes its own check.
        const inner: HookNativeDeclaration = { ...fixture.owner("inner"), root: fixture.root };
        const authority = yield* makeRecordingNativeWriteAuthority;
        const result = yield* reconcileNativeHookConfig(
          fixture.args({
            rendered: { PreToolUse: [ownerGroup(audit), ownerGroup(inner)] },
            declarations: [audit, inner],
          }),
        ).pipe(Effect.provide(authority.layer), Effect.result);
        expect(Result.isFailure(result) ? result.failure : result).toMatchObject({
          _tag: "NativeLocationError",
          reason: "source-overlap",
          target: fixture.file,
        });
        expect(yield* authority.observed).toEqual({ protectedPaths: [], records: [] });
        expect(yield* fixture.contents).toBe(raw);
      }),
    ),
  );

  it.effect("refuses an alias that names a different file inside the root before any write", () =>
    scoped(
      Effect.gen(function* () {
        const fixture = yield* makeFixture;
        const audit = fixture.owner("audit");
        const raw = settings({ PreToolUse: [foreignGroup] });
        yield* fixture.write(raw);
        const other = `${fixture.file}.other`;
        const alias = `${fixture.file}.alias`;
        yield* fixture.base.writeFileString(other, raw);
        yield* fixture.base.symlink(other, alias);
        const args = fixture.args({
          aliases: [fixture.file, alias],
          rendered: { PreToolUse: [ownerGroup(audit)] },
          declarations: [audit],
        });
        for (const input of [{ ...args, dryRun: true }, args]) {
          const authority = yield* makeRecordingNativeWriteAuthority;
          const result = yield* reconcileNativeHookConfig(input).pipe(
            Effect.provide(authority.layer),
            Effect.result,
          );
          expect(Result.isFailure(result) ? result.failure : result).toMatchObject({
            _tag: "HookConfigInvalid",
            detail: "Hook alias changed after planning",
          });
          expect(yield* authority.observed).toEqual({ protectedPaths: [], records: [] });
          expect(yield* fixture.contents).toBe(raw);
          expect(yield* fixture.base.readFileString(other)).toBe(raw);
        }
      }),
    ),
  );
});
