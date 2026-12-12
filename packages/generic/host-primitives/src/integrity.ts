/** SHA-512 SRI digests shared by AXM host operations. */

// Intentional escape hatch: node:crypto provides the host's SHA-512 implementation.
import { createHash } from "node:crypto";

/** Compute a SHA-512 integrity string in `sha512-<base64>` format. */
export const sha512Integrity = (bytes: Uint8Array): string =>
  `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
