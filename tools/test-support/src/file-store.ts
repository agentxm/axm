type FileType = "directory" | "file" | "symlink";

/**
 * Synchronous fixture setup and inspection shared by the native and memory adapters.
 * Supply absolute paths and create parent directories before writing. I/O errors throw.
 *
 * @example
 * ```ts
 * import { makeMemoryFileSystem, type FileStore } from "@agentxm/test-support";
 * const files: FileStore = makeMemoryFileSystem().files;
 * const dir = files.makeTempDirectory("fixture-");
 * files.writeFile(dir + "/file", "value");
 * files.readFileString(dir + "/file"); // "value"
 * files.remove(dir);
 * ```
 */
export interface FileStore {
  /** Check whether a path resolves, following links. */
  readonly exists: (target: string) => boolean;
  /** Create a directory and any missing parents. */
  readonly makeDirectory: (target: string) => void;
  /** Create a disposable directory under the temporary root and return its path. */
  readonly makeTempDirectory: (prefix: string) => string;
  /** List the immediate children and their entry types, including symbolic links. */
  readonly readDirectory: (
    target: string,
  ) => ReadonlyArray<{ readonly name: string; readonly type: FileType }>;
  /** Read the complete file as bytes. */
  readonly readFile: (target: string) => Uint8Array;
  /** Read the complete file as UTF-8. */
  readonly readFileString: (target: string) => string;
  /** Read the stored target of a symbolic link without resolving it. */
  readonly readLink: (target: string) => string;
  /** Resolve an existing path and any links to its canonical location. */
  readonly realPath: (target: string) => string;
  /** Remove a tree recursively. Missing paths are harmless. */
  readonly remove: (target: string) => void;
  /** Inspect an entry without following links. Missing paths return undefined. */
  readonly type: (target: string) => FileType | undefined;
  /** Replace the file with the given bytes or UTF-8 text. */
  readonly writeFile: (target: string, content: string | Uint8Array) => void;
}
