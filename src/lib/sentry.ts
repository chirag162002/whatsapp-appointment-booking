import type { BrowserOptions } from "@sentry/nextjs";
import { scrub } from "./scrub";

/** Shared by browser and server. Without a DSN, Sentry does nothing. */
export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: 0.1,
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
  },
  beforeSend: (event) => scrub(event),
  beforeSendTransaction: (event) => scrub(event),
  beforeBreadcrumb: (breadcrumb) => scrub(breadcrumb),
} satisfies BrowserOptions;
