import { describe, expect, it } from "@effect/vitest";
import { fc as FastCheck, it as fastCheckIt } from "@fast-check/vitest";
import * as Effect from "effect/Effect";
import { crc32 } from "node:zlib";
import {
  checkForbiddenSourceEntries,
  defaultReadEntry,
  parseZipCentralDirectory,
  validateArchive,
} from "../index.js";
import {
  buildDecompressionBombZip,
  buildSymlinkZip,
  buildZip,
  textContent,
} from "./test-zip-helpers.js";

// Fixed ZIP v1 record offsets used to forge archives that a writer would not produce.
const EOCD_SIZE = 22;
const EOCD = {
  diskNumber: 4,
  entriesOnDisk: 8,
  totalEntries: 10,
  cdirOffset: 16,
  commentLength: 20,
} as const;
const CENTRAL = { flags: 8, compressedSize: 20 } as const;
const LOCAL = { compressionMethod: 8, fileName: 30 } as const;

interface ZipLayout {
  readonly view: DataView;
  readonly eocd: number;
  readonly cdir: number;
}

const helloContent = textContent("hello world");
const helloZip = () => buildZip([{ fileName: "hello.txt", content: helloContent }]);

const forge = (edit: (layout: ZipLayout) => void, fileNames: readonly string[] = ["hello.txt"]) => {
  const zip = buildZip(fileNames.map((fileName) => ({ fileName, content: helloContent })));
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const eocd = zip.length - EOCD_SIZE;
  edit({ view, eocd, cdir: view.getUint32(eocd + EOCD.cdirOffset, true) });
  return zip;
};

const concat = (...parts: readonly Uint8Array[]) => {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
};

/** Give the end record a comment, which may itself hold a forged end record. */
const withComment = (zip: Uint8Array, comment: Uint8Array) => {
  const commented = concat(zip, comment);
  new DataView(commented.buffer).setUint16(
    zip.length - EOCD_SIZE + EOCD.commentLength,
    comment.length,
    true,
  );
  return commented;
};

const expectMalformed = (zip: Uint8Array, message: RegExp) =>
  Effect.gen(function* () {
    const error = yield* Effect.flip(parseZipCentralDirectory(zip));
    expect(error.code).toBe("malformed_archive");
    expect(error.message).toMatch(message);
  });

describe("parseZipCentralDirectory", () => {
  it.effect("parses a valid ZIP and locates each entry's verified data", () =>
    Effect.gen(function* () {
      const deflated = textContent("deflated ".repeat(64));
      const zip = buildZip([
        { fileName: "hello.txt", content: helloContent },
        { fileName: "dir/deflated.txt", content: deflated, compressionMethod: 8 },
      ]);
      const entries = yield* parseZipCentralDirectory(zip);

      expect(entries.map(({ fileName }) => fileName)).toEqual(["hello.txt", "dir/deflated.txt"]);
      const [stored, compressed] = entries;
      expect(stored).toMatchObject({
        versionMadeBy: 20,
        crc32: crc32(helloContent),
        uncompressedSize: 11,
        localHeaderOffset: 0,
        localDataOffset: LOCAL.fileName + "hello.txt".length,
      });
      expect(compressed?.crc32).toBe(crc32(deflated));
      if (stored === undefined || compressed === undefined) return;
      expect(zip.subarray(stored.localDataOffset, stored.localDataOffset + 11)).toEqual(
        helloContent,
      );
      expect(yield* defaultReadEntry(zip, compressed)).toEqual(deflated);
    }),
  );

  it.effect("rejects trailing bytes after the end-of-central-directory record", () =>
    expectMalformed(concat(helloZip(), new Uint8Array([0])), /not found at the archive end/),
  );

  it.effect("rejects a second end record hidden in the archive comment", () => {
    const zip = helloZip();
    return expectMalformed(withComment(zip, zip.slice(zip.length - EOCD_SIZE)), /more than one/);
  });

  it.effect("rejects a multi-disk archive", () =>
    expectMalformed(
      forge(({ view, eocd }) => view.setUint16(eocd + EOCD.diskNumber, 1, true)),
      /Multi-disk/,
    ),
  );

  it.effect("rejects a ZIP64 central directory sentinel", () =>
    expectMalformed(
      forge(({ view, eocd }) => view.setUint32(eocd + EOCD.cdirOffset, 0xffffffff, true)),
      /ZIP64 archives/,
    ),
  );

  it.effect("rejects a ZIP64 entry sentinel", () =>
    expectMalformed(
      forge(({ view, cdir }) => view.setUint32(cdir + CENTRAL.compressedSize, 0xffffffff, true)),
      /ZIP64 entries/,
    ),
  );

  it.effect("rejects a central directory that does not end at the end record", () => {
    const zip = helloZip();
    const gap = concat(
      zip.subarray(0, zip.length - EOCD_SIZE),
      new Uint8Array(4),
      zip.subarray(zip.length - EOCD_SIZE),
    );
    return expectMalformed(gap, /does not end at the end-of-central-directory/);
  });

  it.effect("rejects an end record that declares fewer entries than the directory holds", () =>
    expectMalformed(
      forge(
        ({ view, eocd }) => {
          view.setUint16(eocd + EOCD.entriesOnDisk, 1, true);
          view.setUint16(eocd + EOCD.totalEntries, 1, true);
        },
        ["a.txt", "b.txt"],
      ),
      /holds 2 entries, but the archive declares 1/,
    ),
  );

  it.effect("rejects an entry flagged encrypted in the central directory", () =>
    expectMalformed(
      forge(({ view, cdir }) => view.setUint16(cdir + CENTRAL.flags, 1, true)),
      /Encrypted/,
    ),
  );

  it.effect("rejects local and central file names that disagree", () =>
    expectMalformed(
      forge(({ view }) => view.setUint8(LOCAL.fileName, "j".charCodeAt(0))),
      /file names disagree/,
    ),
  );

  it.effect("rejects local and central compression methods that disagree", () =>
    expectMalformed(
      forge(({ view }) => view.setUint16(LOCAL.compressionMethod, 8, true)),
      /compression methods disagree/,
    ),
  );

  it.effect("rejects entry data that overlaps the central directory", () =>
    expectMalformed(
      forge(({ view, cdir }) => view.setUint32(cdir + CENTRAL.compressedSize, 12, true)),
      /exceeds archive bounds/,
    ),
  );
});

describe("validateArchive", () => {
  it.effect("owns bytes and entry facts across caller mutations and repeated admission", () =>
    Effect.gen(function* () {
      const original = buildZip([{ fileName: "entry.txt", content: textContent("original") }]);
      const input = Buffer.from(original);
      const archive = yield* validateArchive(input);
      input.fill(0);
      archive.copyBytes().fill(0);
      (yield* archive.readEntry("entry.txt")).fill(0);
      expect(archive.copyBytes()).toEqual(original);
      expect(new TextDecoder().decode(yield* archive.readEntry("entry.txt"))).toBe("original");
      expect(Object.isFrozen(archive)).toBe(true);
      expect(Object.isFrozen(archive.entries)).toBe(true);
      expect(Object.isFrozen(archive.entries[0])).toBe(true);
      expect(yield* validateArchive(archive)).toBe(archive);
      expect((yield* validateArchive(archive, { maxEntries: 0 }).pipe(Effect.flip)).code).toBe(
        "entry_count_exceeded",
      );
      expect(
        (yield* validateArchive(archive, { maxDecompressedBytes: 1 }).pipe(Effect.flip)).code,
      ).toBe("decompression_limit_exceeded");
    }),
  );

  it.effect("rejects path traversal entries", () =>
    Effect.gen(function* () {
      const zip = buildZip([{ fileName: "../escape.txt", content: textContent("escaped") }]);
      const error = yield* Effect.flip(validateArchive(zip));
      expect(error.code).toBe("path_traversal");
    }),
  );

  it.effect("rejects duplicate entries", () =>
    Effect.gen(function* () {
      const zip = buildZip([
        { fileName: "README.md", content: textContent("first") },
        { fileName: "readme.md", content: textContent("second") },
      ]);
      const error = yield* Effect.flip(validateArchive(zip));
      expect(error.code).toBe("duplicate_entry");
    }),
  );

  fastCheckIt.prop(
    {
      drive: FastCheck.constantFrom(..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"),
      separator: FastCheck.constantFrom("/", "\\"),
      name: FastCheck.stringMatching(/^[A-Za-z0-9]{1,24}$/),
    },
    { numRuns: 100, seed: 0x41584d },
  )("rejects Windows drive-letter paths", ({ drive, separator, name }) =>
    // eslint-disable-next-line no-restricted-syntax -- The fast-check Vitest adapter requires a Promise-returning property callback.
    Effect.runPromise(
      Effect.gen(function* () {
        const fileName = `${drive}:${separator}${name}.txt`;
        const zip = buildZip([{ fileName, content: textContent("unsafe") }]);
        const error = yield* Effect.flip(validateArchive(zip));
        expect(error.code).toBe("absolute_path");
      }),
    ),
  );

  it.effect("rejects symlink entries", () =>
    Effect.gen(function* () {
      const zip = buildSymlinkZip("link.txt", "/etc/passwd");
      const error = yield* Effect.flip(validateArchive(zip));
      expect(error.code).toBe("symlink_entry");
    }),
  );

  for (const target of ["nested/../../outside", "C:outside", "\\outside"]) {
    it.effect(`rejects unsafe link target ${JSON.stringify(target)}`, () =>
      Effect.gen(function* () {
        const error = yield* validateArchive(buildSymlinkZip("link", target)).pipe(Effect.flip);
        expect(error.code).toBe("symlink_entry");
      }),
    );
  }

  it.effect("resolves intermediate links before parent segments", () =>
    Effect.gen(function* () {
      const error = yield* validateArchive(
        buildZip([
          {
            fileName: "nested/root",
            content: textContent(".."),
            externalAttributes: 0o120777 << 16,
          },
          {
            fileName: "escape",
            content: textContent("nested/root/../outside"),
            externalAttributes: 0o120777 << 16,
          },
        ]),
      ).pipe(Effect.flip);
      expect(error.code).toBe("symlink_entry");
    }),
  );

  it.effect("rejects entries nested under a link", () =>
    Effect.gen(function* () {
      const error = yield* validateArchive(
        buildZip([
          {
            fileName: "parent",
            content: textContent("target"),
            externalAttributes: 0o120777 << 16,
          },
          { fileName: "parent/child", content: textContent("child") },
        ]),
      ).pipe(Effect.flip);
      expect(error.code).toBe("malformed_archive");
    }),
  );

  for (const name of ["a//b", "a\\b"]) {
    it.effect(`rejects ambiguous member ${JSON.stringify(name)}`, () =>
      Effect.gen(function* () {
        const error = yield* validateArchive(
          buildZip([{ fileName: name, content: textContent("content") }]),
        ).pipe(Effect.flip);
        expect(error.code).toBe("malformed_archive");
      }),
    );
  }

  it.effect("rejects file/directory aliases", () =>
    Effect.gen(function* () {
      const alias = yield* validateArchive(
        buildZip([
          { fileName: "folder", content: textContent("content") },
          { fileName: "folder/", content: new Uint8Array() },
        ]),
      ).pipe(Effect.flip);
      expect(alias.code).toBe("duplicate_entry");
    }),
  );

  it.effect("bounds link-target decoding before allocating path segments", () =>
    Effect.gen(function* () {
      const error = yield* validateArchive(buildSymlinkZip("link", "a/".repeat(32769))).pipe(
        Effect.flip,
      );
      expect(error.code).toBe("symlink_entry");
    }),
  );

  it.effect("rejects compression bombs", () =>
    Effect.gen(function* () {
      const zip = buildDecompressionBombZip(300 * 1024 * 1024, 100);
      const error = yield* Effect.flip(validateArchive(zip));
      expect(["decompression_limit_exceeded", "compression_ratio_exceeded"]).toContain(error.code);
    }),
  );
});

describe("checkForbiddenSourceEntries", () => {
  const entriesFor = (fileNames: readonly string[]) =>
    parseZipCentralDirectory(
      buildZip(fileNames.map((fileName) => ({ fileName, content: textContent("content") }))),
    );

  for (const fileName of ["src/node_modules/x.js", ".git/config", ".env", "conf/.env.production"]) {
    it.effect(`rejects "${fileName}"`, () =>
      Effect.gen(function* () {
        const entries = yield* entriesFor(["skill.json", fileName]);
        const error = yield* Effect.flip(checkForbiddenSourceEntries(entries));

        expect(error.code).toBe("forbidden_entry");
        expect(error.entry).toBe(fileName);
      }),
    );
  }
});
