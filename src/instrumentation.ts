import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry";

// Everything runs on the Node.js runtime; there is no edge code.
export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") Sentry.init(sentryOptions);
}

export const onRequestError = Sentry.captureRequestError;
