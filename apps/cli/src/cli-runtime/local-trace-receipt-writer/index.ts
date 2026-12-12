import { open } from "node:fs/promises";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";

/** The invocation already owns this exclusively opened receipt handle. */
export interface LocalTraceReceiptHandle {
  readonly write: (
    bytes: Uint8Array,
    offset: number,
    length: number,
    position: number,
  ) => Promise<{ readonly bytesWritten: number }>;
  readonly truncate: (length: number) => Promise<void>;
  readonly close: () => Promise<void>;
}

/**
 * Filesystem promises cannot be cancelled by interrupting their Effect waiter.
 * A slow startup snapshot can outlive its waiter. Serialize later snapshots
 * and close behind the actual I/O so completion can still replace identity.
 */
export const makeLocalTraceReceiptWriter = (handle: LocalTraceReceiptHandle) => {
  let available = true;
  let pendingWrite = Promise.resolve();
  let fileLength = 0;
  let pendingClose: Promise<void> | undefined;
  let lastPersisted: string | undefined;

  // This native promise owns each scheduled write/truncate until it settles.
  // Retirement stops further I/O; it cannot cancel an already scheduled call.
  const persist = async (data: string) => {
    if (!available || data === lastPersisted) return;
    const bytes = new TextEncoder().encode(data);
    let offset = 0;
    while (available && offset < bytes.length) {
      const remaining = bytes.length - offset;
      const { bytesWritten } = await handle.write(bytes, offset, remaining, offset);
      if (!Number.isInteger(bytesWritten) || bytesWritten <= 0 || bytesWritten > remaining) {
        available = false;
        return;
      }
      offset += bytesWritten;
    }
    if (!available) return;
    // The exclusive open starts empty. Only a shorter document leaves a stale tail.
    if (bytes.length < fileLength) await handle.truncate(bytes.length);
    fileLength = bytes.length;
    if (available) lastPersisted = data;
  };

  return {
    write: (data: string): Effect.Effect<void> =>
      Effect.suspend(() => {
        if (!available) return Effect.void;
        const pending = pendingWrite
          .then(() => persist(data))
          .catch(() => {
            available = false;
          });
        pendingWrite = pending;
        return Effect.promise(() => pending).pipe(
          Effect.timeoutOption("100 millis"),
          Effect.asVoid,
        );
      }),
    close: Effect.suspend(() => {
      available = false;
      const pending =
        pendingClose ??
        pendingWrite
          .then(() => handle.close())
          .then(
            () => undefined,
            () => undefined,
          );
      pendingClose = pending;
      return Effect.promise(() => pending).pipe(
        Effect.interruptible,
        Effect.timeoutOption("25 millis"),
        Effect.asVoid,
      );
    }),
  };
};

/** A native positional handle can finish opening even after both Effect waits expire. */
export const LocalTraceReceiptOpen = Context.Reference<
  (destination: string) => Promise<LocalTraceReceiptHandle>
>("axm.sh/cli-runtime/local-trace-receipt-writer/LocalTraceReceiptOpen", {
  defaultValue: () => (destination) => open(destination, "wx", 0o600),
});

export interface LocalTraceReceipt {
  readonly ready: Effect.Effect<void>;
  readonly write: (snapshot: () => string) => Effect.Effect<void>;
  readonly close: Effect.Effect<void>;
}

/** Begin the exclusive open once. Retire even a handle delivered after release. */
export const beginLocalTraceReceipt = Effect.fnUntraced(function* (
  destination: string | undefined,
) {
  if (!destination) return undefined;
  const open = yield* LocalTraceReceiptOpen;
  let writer: ReturnType<typeof makeLocalTraceReceiptWriter> | undefined;
  let retired = false;
  const opening = Promise.resolve()
    .then(() => open(destination))
    .then(
      (handle) => {
        if (retired) return handle.close().catch(() => undefined);
        writer = makeLocalTraceReceiptWriter(handle);
        return undefined;
      },
      () => undefined,
    );
  return {
    ready: Effect.promise(() => opening),
    write: (snapshot) => Effect.suspend(() => writer?.write(snapshot()) ?? Effect.void),
    close: Effect.suspend(() => {
      retired = true;
      return writer?.close ?? Effect.void;
    }),
  } satisfies LocalTraceReceipt;
});
