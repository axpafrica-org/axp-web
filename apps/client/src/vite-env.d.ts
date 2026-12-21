/// <reference types="vite/client" />

// Global constants defined at build time
declare const __ROUTE_MESSAGING_ENABLED__: boolean;

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  /** The customer portal, e.g. https://dev.app.axpafrica.com. Defaults to https://app.axpafrica.com. */
  readonly VITE_PORTAL_URL?: string;
}
