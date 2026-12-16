// Which places a page may load from. Only scripts carrying this request's nonce
// run, plus what they load themselves (that is how Meta's sign-up script works).
const origin = (url: string | undefined) => (url ? new URL(url).origin : "");

export function contentSecurityPolicy(nonce: string, dev: boolean) {
  const supabase = origin(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const facebook = "https://*.facebook.com https://*.facebook.net";
  const rules = {
    "default-src": "'self'",
    "script-src": `'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src": "'self' 'unsafe-inline'",
    "img-src": `'self' data: ${facebook}`,
    "font-src": "'self'",
    // The live queue uses a socket to the same host as the API.
    "connect-src": `'self' ${supabase} ${supabase.replace(/^http/, "ws")} ${origin(process.env.NEXT_PUBLIC_SENTRY_DSN)} ${facebook}`,
    "frame-src": facebook,
    "object-src": "'none'",
    "base-uri": "'self'",
    "frame-ancestors": "'none'",
  };
  return Object.entries(rules)
    .map(([name, value]) => `${name} ${value.replace(/\s+/g, " ").trim()}`)
    .join("; ");
}
