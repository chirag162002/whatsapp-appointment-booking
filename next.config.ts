import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

if (process.env.VERCEL_ENV === "production" && process.env.WHATSAPP_MODE !== "meta") {
  throw new Error("Production must set WHATSAPP_MODE=meta: the simulator is for testing only.");
}

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "no-referrer" },
];

const nextConfig: NextConfig = {
  // Local invite links use 127.0.0.1; without this the dev server blocks its scripts.
  allowedDevOrigins: ["127.0.0.1"],
  // CLAUDE.md is written by hand; stop Next.js generating AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  telemetry: false,
});
