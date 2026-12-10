import type { FirstWorkContext } from "./workspace-observation-first-receipt.js";
/** Observe callback-based file descriptors used by the platform's bounded archive reader. */
import type fs from "node:fs";
import path from "node:path";
import type { makeFirstWorkRecorder } from "./workspace-observation-first-work.js";

type ArchiveRecorder = ReturnType<ReturnType<typeof makeFirstWorkRecorder>["openArchive"]>;

export const observeRegistryArchiveReads = (
  fsPort: typeof fs,
  fixture: string | undefined,
  context: () => FirstWorkContext | undefined,
  recorder: ReturnType<typeof makeFirstWorkRecorder>,
) => {
  if (!fixture) return;
  const descriptors = new Map<number, { stream: ArchiveRecorder; offset: number }>();
  for (const method of ["open", "read", "close"] as const) {
    const original = fsPort[method];
    Object.defineProperty(fsPort, method, {
      value: new Proxy(original, {
        apply(target, receiver, raw: unknown[]) {
          const callback = raw.at(-1);
          if (typeof callback !== "function") return Reflect.apply(target, receiver, raw);
          const operand = raw[0];
          if (method === "open" && typeof operand === "string") {
            const file = path.resolve(operand);
            const at = context();
            const stage =
              file.endsWith(".zip") &&
              file.startsWith(fixture + path.sep) &&
              (at?.registryStage ?? at?.archiveDecision);
            if (stage)
              raw[raw.length - 1] = function (this: unknown, error: unknown, fd: number) {
                if (!error)
                  descriptors.set(fd, {
                    stream: recorder.openArchive(recorder.identity(file), stage),
                    offset: 0,
                  });
                return Reflect.apply(callback, this, [error, fd]);
              };
          } else if (typeof operand === "number") {
            const selected = descriptors.get(operand);
            if (method === "close") descriptors.delete(operand);
            if (selected && method === "read") {
              const options = raw[1];
              if (
                !options ||
                typeof options !== "object" ||
                !("buffer" in options) ||
                !(options.buffer instanceof Uint8Array)
              ) {
                descriptors.delete(operand);
              } else {
                const buffer = options.buffer;
                const offset = "offset" in options ? options.offset : 0;
                const position = "position" in options ? options.position : null;
                if (
                  typeof offset !== "number" ||
                  (position !== null && Number(position) !== selected.offset)
                ) {
                  descriptors.delete(operand);
                } else
                  raw[raw.length - 1] = function (
                    this: unknown,
                    error: unknown,
                    n: number,
                    ...tail: unknown[]
                  ) {
                    if (error || n === 0) descriptors.delete(operand);
                    if (!error && n === 0) selected.stream.finish();
                    if (!error && n > 0) {
                      selected.stream.update(buffer.subarray(offset, offset + n));
                      selected.offset += n;
                    }
                    return Reflect.apply(callback, this, [error, n, ...tail]);
                  };
              }
            }
          }
          return Reflect.apply(target, receiver, raw);
        },
      }),
    });
  }
};

// A local upload hashes its current index decision under a Registry entry lock.
// Bind that right to the actual successful hard link and current index selection.
export const observeRegistryPublicationLocks = (port: typeof fs, fixture: string | undefined) => {
  const held = new Map<string, { claim: number; checked: boolean }>();
  let sequence = 0;
  if (fixture)
    for (const method of ["link", "access", "readFile", "rm", "unlink"] as const) {
      const original = port[method];
      Object.defineProperty(port, method, {
        value: new Proxy(original, {
          apply(target, receiver, args: unknown[]) {
            const input = method === "link" ? args[1] : args[0];
            const callback = args.at(-1);
            if (typeof input !== "string" || typeof callback !== "function")
              return Reflect.apply(target, receiver, args);
            const selected = path.resolve(input),
              entry = path.dirname(selected);
            const name = path.basename(selected);
            if (
              !selected.startsWith(fixture + path.sep) ||
              (name !== "index.json" && name !== ".publish.lock")
            )
              return Reflect.apply(target, receiver, args);
            const source = args[0];
            args[args.length - 1] = function (this: unknown, error: unknown, ...rest: unknown[]) {
              if (
                name === ".publish.lock" &&
                method === "link" &&
                !error &&
                typeof source === "string" &&
                path.basename(source) === "owner.json" &&
                path.basename(path.dirname(source)).startsWith(".publication-") &&
                path.dirname(path.dirname(path.resolve(source))) === entry
              )
                held.set(entry, { claim: ++sequence, checked: false });
              if (name === ".publish.lock" && (method === "rm" || method === "unlink") && !error)
                held.delete(entry);
              const receipt = held.get(entry);
              if (
                name === "index.json" &&
                receipt &&
                ((method === "access" &&
                  typeof error === "object" &&
                  error !== null &&
                  "code" in error &&
                  error.code === "ENOENT") ||
                  (method === "readFile" &&
                    !error &&
                    (typeof rest[0] === "string" || rest[0] instanceof Uint8Array)))
              )
                receipt.checked = true;
              return Reflect.apply(callback, this, [error, ...rest]);
            };
            return Reflect.apply(target, receiver, args);
          },
        }),
      });
    }
  return (directory: string) => {
    const checked = held.get(path.resolve(directory));
    return checked?.checked ? checked.claim : undefined;
  };
};

/** Count actual private directory allocations and completed file writes. The
 * process report keeps only the stage and cardinalities, never package paths.
 */
export const registryExtractions = () => {
  const roots = new Map<
    string,
    { stage: string; files: number; bytes: number; children: Map<string, Set<string>> }
  >();
  const under = (directory: string) => {
    let root = directory;
    while (root !== path.dirname(root)) {
      const extraction = roots.get(root);
      if (extraction) return { root, extraction };
      root = path.dirname(root);
    }
    return undefined;
  };
  return {
    allocated(prefix: string, directory: string, stage: string | undefined) {
      if (
        path.basename(prefix) === "axm-registry-package-" &&
        path.dirname(directory) === path.dirname(prefix) &&
        directory.startsWith(prefix) &&
        directory.length > prefix.length
      ) {
        const root = path.resolve(directory);
        roots.set(root, { stage: stage ?? "standalone", files: 0, bytes: 0, children: new Map() });
        return root;
      }
      return undefined;
    },
    written(file: string, size: number) {
      let target = path.resolve(file);
      const held = under(path.dirname(target));
      if (!held) return;
      held.extraction.files++;
      held.extraction.bytes += size;
      while (target !== held.root) {
        const parent = path.dirname(target);
        const members = held.extraction.children.get(parent) ?? new Set<string>();
        members.add(path.basename(target));
        held.extraction.children.set(parent, members);
        target = parent;
      }
    },
    listing(directory: string, entries: readonly unknown[]) {
      const held = under(directory);
      if (!held) return undefined;
      if (held.extraction.files === 0)
        return entries.length === 0 && directory === held.root
          ? { root: held.root, state: "empty" as const }
          : undefined;
      const expected = held.extraction.children.get(directory);
      if (
        !expected ||
        expected.size !== entries.length ||
        expected.size !== new Set(entries).size ||
        !entries.every((entry) => typeof entry === "string" && expected.has(entry))
      )
        return undefined;
      return { root: held.root, state: "written" as const };
    },
    rows: () => [...roots.values()].map(({ stage, files, bytes }) => ({ stage, files, bytes })),
  };
};
