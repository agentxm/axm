/**
 * Deterministic service layers for Registry access tests.
 * Tests, specifications, and development benchmarks may import this module;
 * production source composes real services at the application boundary.
 *
 * @experimental This API is unstable and may change without notice.
 */

export { AuthClientTest, TokenExchangeTest } from "./authentication/auth-client.js";
export { CredentialStoreTest } from "./credentials/credential-store.js";
export type { CredentialFile } from "./credentials/schema.js";
export { WorkloadCredentialsTest } from "./credentials/workload-credentials.js";
// Each test layer's recorded state appears in dependents' inferred test-context
// types, so their declaration emit must be able to name it; knip skips exports
// tagged public.
export {
  DeviceLoginInteractionTest,
  /** @public */
  type DeviceLoginInteractionTestState,
} from "./authentication/device-login.js";
export {
  AuthLoginPresenterTest,
  /** @public */
  type AuthLoginPresenterTestState,
} from "./authentication/login-presenter.js";
export { PendingDeviceLoginStoreTest } from "./authentication/pending-device-login-store.js";
