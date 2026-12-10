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

describe("native Hook configuration runs", () => {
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
