/**
 * The version every newly authored extension starts at.
 *
 * Creating, forking, and importing all begin an extension's own release history,
 * so they share one starting point regardless of extension type.
 *
 * @experimental This API is unstable and may change without notice.
 */

import { decodeVersionSync } from "@agentxm/extension-model/unstable/version-constraints";

export const INITIAL_EXTENSION_VERSION = decodeVersionSync("0.1.0");
