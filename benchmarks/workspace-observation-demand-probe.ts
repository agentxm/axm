/** Independent, benchmark-only consumers of the actual workspace reader selected by normal dispatch. */
import crypto, { Hash } from "node:crypto";
import { nativeCallSites, type makeFirstWorkRecorder } from "./workspace-observation-first-work.js";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";

type StateOwner = "settings" | "locks" | "desired";
type Owner = StateOwner | "records";
interface ObservedPhase {
  readonly readers?: Readonly<Record<StateOwner, object>>;
  readonly observations: boolean;
  readonly isActive: () => boolean;
}
interface Comparison {
  compared: number;
  failedAnswers: number;
  underlying: Record<string, number>;
}
const phase = Context.Reference<ObservedPhase | undefined>(
  "@agentxm/workspace-kernel/operations/observation-cell/CurrentObservationScope",
  { defaultValue: () => undefined },
);
const secondary = Context.Reference<Comparison | undefined>(
  "axm/benchmark/independent-second-consumer",
  { defaultValue: () => undefined },
);
const comparisons = new Map<string, Comparison>();
export const isReplay = () => {
  const fiber = Fiber.getCurrent();
  return fiber !== undefined && Context.get(fiber.context, secondary) !== undefined;
};

/** Record physical work, tagged by the independent consumer's fiber, even across asynchronous I/O. */
export const secondConsumerWork = (operation: string) => {
  const fiber = Fiber.getCurrent();
  const result = fiber && Context.get(fiber.context, secondary);
  if (result) result.underlying[operation] = (result.underlying[operation] ?? 0) + 1;
};
export const demandComparisons = () => Object.fromEntries(comparisons);

const resultFor = (name: string): Comparison => {
  const recorded = comparisons.get(name);
  if (recorded) return recorded;
  const result: Comparison = { compared: 0, failedAnswers: 0, underlying: {} };
  comparisons.set(name, result);
  return result;
};

const replayArguments = (owner: Owner, name: string, args: ReadonlyArray<unknown>) => {
  if (owner !== "locks" || name !== "acceptedEntry") return args;
  const options = args[2];
  if (typeof options !== "object" || options === null || !("receiveLockfile" in options))
    return args;
  // The command receives its callback exactly once. The independent reader requests the same entry.
  const { receiveLockfile, ...inputs } = options;
  void receiveLockfile;
  return [args[0], args[1], inputs];
};

export const challengeReader = <Service extends object>(
  owner: Owner,
  service: Service,
  boundSettings?: object,
): Service => {
  const run = (
    name: string,
    original: Effect.Effect<unknown, unknown, unknown>,
    again: () => unknown,
  ): Effect.Effect<unknown, unknown, unknown> =>
    Effect.gen(function* () {
      const active = yield* phase;
      if (
        !active?.isActive() ||
        !active.readers ||
        (owner === "records"
          ? !active.observations || active.readers.settings !== boundSettings
          : active.readers[owner] !== wrapped) ||
        (yield* secondary)
      )
        return yield* original;

      const first = yield* Effect.result(original);
      if (active.isActive() && (yield* phase) === active) {
        const other = again();
        if (!Effect.isEffect(other))
          throw new Error("Workspace reader returned a different contract.");
        const recorded = resultFor(owner + "." + name);
        const next = yield* Effect.result(other).pipe(Effect.provideService(secondary, recorded));
        recorded.compared++;
        if (!isDeepStrictEqual(first, next)) recorded.failedAnswers++;
      }
      return first._tag === "Failure" ? yield* Effect.fail(first.failure) : first.success;
    });
  // Preserve the real reader's method arguments and Effect environment. For a method,
  // each consumer constructs its own Effect as an independent CLI feature would.
  const wrapped: Service = new Proxy(service, {
    get(target, key, receiver) {
      const member: unknown = Reflect.get(target, key, receiver);
      if (typeof key !== "string") return member;
      if (Effect.isEffect(member))
        return run(key, member, () => Reflect.get(target, key, receiver));
      if (typeof member !== "function") return member;
      return (...args: readonly unknown[]) => {
        const original: unknown = Reflect.apply(member, target, args);
        return Effect.isEffect(original)
          ? run(key, original, () =>
              Reflect.apply(member, target, replayArguments(owner, key, args)),
            )
          : original;
      };
    },
  });
  return wrapped;
};

type MockModule = (file: string, factory: () => Record<string, unknown>) => unknown;
const constructor = (file: string) =>
  fileURLToPath(
    new URL(
      "../packages/core/workspace-kernel/src/workspace-state/workspace/" + file + ".ts",
      import.meta.url,
    ),
  );

const nativeOrigin = Context.Reference<string | undefined>(
  "axm/benchmark/native-file-port-origin",
  {
    defaultValue: () => undefined,
  },
);
export const selectedNativeOrigin = (fiber: ReturnType<typeof Fiber.getCurrent>) =>
  fiber && Context.get(fiber.context, nativeOrigin);

/** Diagnostic construction stacks distinguish the consumer calling an Effect filesystem port
 * from the Node callback that executes its work on the fiber a few frames later. */
const observeNativePortOrigin = async (mockModule: MockModule) => {
  const portModule = import.meta.resolve("effect/FileSystem");
  const original: typeof import("effect/FileSystem") = await import(portModule);
  for (const [module, names] of [
    [
      "locations/native-address.ts",
      ["resolveNativeReferent", "resolveNativeEntry", "resolveObservedNativeEntry"],
    ],
    [
      "agent-adapters/native-config-syntax.ts",
      [
        "parseNativeConfigRoot",
        "withNativeConfigReadView",
        "withNativeConfigObservationView",
        "withNativeConfigPublicationView",
      ],
    ],
  ] as const) {
    const file = new URL("../packages/core/workspace-kernel/src/" + module, import.meta.url).href;
    const actual: Record<string, unknown> = await import(file);
    const exported: Record<string, unknown> = { ...actual };
    for (const name of names) {
      const fn = actual[name];
      if (typeof fn !== "function") throw new Error("Missing native consumer " + name);
      exported[name] = new Proxy(fn, {
        apply(target, self, args) {
          const answer: unknown = Reflect.apply(target, self, args);
          if (!Effect.isEffect(answer)) return answer;
          const site = nativeCallSites()
            ?.split(" ")
            .filter((entry) => entry.startsWith("packages/") || entry.startsWith("apps/"))
            .slice(0, 3)
            .join(" ");
          return Effect.updateService(answer, nativeOrigin, (prior) =>
            [prior, name + " " + site].filter(Boolean).join(" | "),
          );
        },
      });
    }
    mockModule(file, () => exported);
  }
  let next = 0;
  mockModule(portModule, () => ({
    ...original,
    make: new Proxy(original.make, {
      apply(make, receiver, args: Parameters<typeof original.make>) {
        const port = Reflect.apply(make, receiver, args);
        const id = ++next;
        for (const name of [
          "readLink",
          "stat",
          "lstat",
          "realPath",
          "exists",
          "access",
          "readFile",
          "readFileString",
          "readDirectory",
        ] as const) {
          const fn = port[name];
          if (typeof fn !== "function") continue;
          const observed = new Proxy(fn, {
            apply(method, self, inputs) {
              const answer: unknown = Reflect.apply(method, self, inputs);
              if (!Effect.isEffect(answer)) return answer;
              const origin =
                nativeCallSites()
                  ?.split(" ")
                  .filter((entry) => entry.startsWith("packages/") || entry.startsWith("apps/"))
                  .slice(0, 2)
                  .join(" ") || "(native)";
              return Effect.updateService(answer, nativeOrigin, (previous) =>
                [previous, name + "[" + id + "] " + origin].filter(Boolean).join(" | "),
              );
            },
          });
          Reflect.set(port, name, observed);
        }
        return port;
      },
    }),
  }));
};

/** Capture normal native work separately from the synthetic replay's work. */
export const installNativeWorkProbe = async (
  mockModule: MockModule,
  first: ReturnType<typeof makeFirstWorkRecorder>,
  current: () => ReturnType<Parameters<typeof makeFirstWorkRecorder>[0]>,
) => {
  if (process.env["AXM_WORKSPACE_WORK_DETAIL"] === "1") await observeNativePortOrigin(mockModule);
  const callbacks = new WeakMap<object, number>();
  let nextCallback = 0;
  const instance = (value: object) => {
    const previous = callbacks.get(value);
    if (previous !== undefined) return previous;
    const id = ++nextCallback;
    callbacks.set(value, id);
    return id;
  };
  const semantics = (value: unknown, visited: Set<object>): unknown => {
    if (typeof value === "function") return ["callback", instance(value)];
    if (typeof value === "bigint" || typeof value === "symbol")
      return [typeof value, String(value)];
    if (typeof value !== "object" || value === null) return value;
    if (visited.has(value)) return ["reference", instance(value)];
    visited.add(value);
    return Object.keys(value)
      .sort()
      .map((key) => {
        const property = Object.getOwnPropertyDescriptor(value, key);
        return [
          key,
          property && "value" in property
            ? semantics(property.value, visited)
            : ["accessor", instance(value)],
        ];
      });
  };
  const parser = <F extends (...args: never[]) => unknown>(label: string, original: F): F =>
    new Proxy(original, {
      apply(target, receiver, args: readonly unknown[]) {
        secondConsumerWork(label);
        const source = args[0];
        // JSONC's second argument is the caller's findings sink, not a grammar choice.
        const parameters = label === "jsonc-parser.parse" ? args.slice(2) : args.slice(1);
        const options = first.identity(JSON.stringify(semantics(parameters, new Set())));
        try {
          const result: unknown = Reflect.apply(target, receiver, args);
          if (!isReplay()) first.parser(label, source, options, "success");
          return result;
        } catch (error) {
          if (!isReplay()) first.parser(label, source, options, "failure");
          throw error;
        }
      },
    });
  JSON.parse = parser("JSON.parse", JSON.parse);
  Uint8Array.from = new Proxy(Uint8Array.from, {
    apply(target, receiver, args: readonly unknown[]) {
      const copy: unknown = Reflect.apply(target, receiver, args);
      if (args.length === 1 && args[0] instanceof Uint8Array && copy instanceof Uint8Array)
        first.copyBuffer(args[0], copy);
      return copy;
    },
  });
  const createHash = new Proxy(crypto.createHash, {
    apply(target, receiver, args: Parameters<typeof crypto.createHash>) {
      const hash = Reflect.apply(target, receiver, args);
      if (!isReplay()) first.hashCreated(hash, args[0]);
      return hash;
    },
  });
  Object.defineProperty(crypto, "createHash", { value: createHash });
  mockModule("node:crypto", () => ({ ...crypto, default: crypto, createHash }));
  Hash.prototype.update = new Proxy(Hash.prototype.update, {
    apply(fn, receiver: object, args) {
      if (!isReplay()) first.hashInput(receiver, args[0], args[1]);
      return Reflect.apply(fn, receiver, args);
    },
  });
  Hash.prototype.copy = new Proxy(Hash.prototype.copy, {
    apply(fn, receiver: object, args) {
      const copy = Reflect.apply(fn, receiver, args);
      if (!isReplay()) first.hashCopy(receiver, copy);
      return copy;
    },
  });
  Hash.prototype.digest = new Proxy(Hash.prototype.digest, {
    apply(fn, receiver, args) {
      secondConsumerWork("Hash.digest");
      const answer: unknown = Reflect.apply(fn, receiver, args);
      if (!isReplay()) first.digest(receiver, answer, args[0]);
      return answer;
    },
  });
  globalThis.fetch = new Proxy(globalThis.fetch, {
    apply(fn, receiver, args: Parameters<typeof fetch>) {
      secondConsumerWork("fetch");
      const at = current();
      const result = Reflect.apply(fn, receiver, args);
      if (!at) return result;
      const [input, init] = args;
      const address = input instanceof Request ? input.url : String(input);
      const method = init?.method ?? (input instanceof Request ? input.method : "GET");
      const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined),
      );
      const key = JSON.stringify([address, [...headers].sort()]);
      return result.then(
        (response) => {
          first.provider("fetch", method, key, String(response.status), at);
          return response;
        },
        (error: unknown) => {
          first.provider("fetch", method, key, "failure", at);
          throw error;
        },
      );
    },
  });
  for (const [module, methods] of [
    ["toml-eslint-parser", ["parseTOML"]],
    ["smol-toml", ["parse"]],
    ["jsonc-parser", ["parse"]],
    ["yaml", ["parse", "parseDocument"]],
  ] as const) {
    const resolved = import.meta.resolve(
      module,
      new URL("../packages/core/workspace-kernel/package.json", import.meta.url).href,
    );
    if (module === "toml-eslint-parser" && resolved !== import.meta.resolve("toml-eslint-parser"))
      throw new Error("The probe and workspace kernel resolved different lockfile parsers.");
    const grammar: Readonly<Record<string, unknown>> = await import(resolved);
    const wrapped = new Map<string, (...args: never[]) => unknown>();
    for (const method of methods) {
      const original = grammar[method];
      if (typeof original !== "function")
        throw new Error("Missing native parser: " + module + "." + method);
      const label = module === "toml-eslint-parser" ? method : module + "." + method;
      wrapped.set(
        method,
        parser(label, (...args: never[]) => Reflect.apply(original, grammar, args)),
      );
    }
    const base = grammar["default"];
    const methodExports = Object.fromEntries(wrapped);
    mockModule(resolved, () => ({
      ...grammar,
      ...(typeof base === "object" && base !== null
        ? {
            default: new Proxy(base, {
              get(target, key, receiver) {
                return typeof key === "string" && wrapped.has(key)
                  ? wrapped.get(key)
                  : Reflect.get(target, key, receiver);
              },
            }),
          }
        : {}),
      ...methodExports,
    }));
  }
};

/** Wrap only domain-reader factories in the measured CLI process. */
export const installDemandProbe = async (mockModule: MockModule) => {
  for (const [owner, file, exported] of [
    ["settings", "settings-reader", "makeSettingsReader"],
    ["locks", "lockfile-reader", "makeLockfileReader"],
    ["desired", "desired-state-reader", "makeDesiredStateReader"],
    ["records", "workspace-records", "makeWorkspaceRecords"],
  ] as const) {
    const source = constructor(file);
    const module: Readonly<Record<string, unknown>> = await import(source);
    const make = module[exported];
    if (typeof make !== "function")
      throw new Error("The measured workspace reader is missing: " + exported);
    const originals = { ...module };
    mockModule(source, () => ({
      ...originals,
      [exported]: (...inputs: unknown[]) => {
        const service: unknown = Reflect.apply(make, undefined, inputs);
        if (typeof service !== "object" || service === null)
          throw new Error("Expected a workspace reader: " + exported);
        if (owner === "records") {
          const view = inputs[3];
          if (
            typeof view !== "object" ||
            view === null ||
            !("readers" in view) ||
            typeof view.readers !== "object" ||
            view.readers === null
          )
            return service;
          if (
            !("settings" in view.readers) ||
            typeof view.readers.settings !== "object" ||
            view.readers.settings === null
          )
            return service;
          return challengeReader(owner, service, view.readers.settings);
        }
        return challengeReader(owner, service);
      },
    }));
  }
};
