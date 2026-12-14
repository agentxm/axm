/// <reference types="bun" />
import * as Effect from "effect/Effect";
import { RegistryAccessFailed } from "@agentxm/registry-access/authentication";

// A compiled CLI owns one process per invocation. The native keyring binding
// uses the file-based Security framework and does not expose its UI policy.
// Set that policy in the calling process before any unattended native operation.
export const disallowKeychainPrompts =
  process.platform !== "darwin"
    ? Effect.void
    : Effect.tryPromise({
        try: async () => {
          const { dlopen } = await import("bun:ffi");
          const security = dlopen("/System/Library/Frameworks/Security.framework/Security", {
            SecKeychainSetUserInteractionAllowed: { args: ["u8"], returns: "i32" },
          });
          try {
            if (security.symbols.SecKeychainSetUserInteractionAllowed(0) !== 0)
              throw new Error("Keychain interaction control unavailable");
          } finally {
            security.close();
          }
        },
        catch: () =>
          new RegistryAccessFailed({
            category: "auth",
            detail: "Keychain access without user interaction is unavailable.",
            suggestions: [
              { description: "Run from an interactive terminal or supply AXM_TOKEN_FILE." },
            ],
          }),
      });
