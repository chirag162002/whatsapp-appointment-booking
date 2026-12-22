import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

if (process.env.VERCEL_ENV === "production" && process.env.WHATSAPP_MODE !== "meta") {
  throw new Error("Production must set WHATSAPP_MODE=meta: the simulator is for testing only.");
}

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Not "no-referrer": that makes browsers send "Origin: null" on our own form posts.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
];

const nextConfig: NextConfig = {
  // Do not tell visitors which software serves them.
  poweredByHeader: false,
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
