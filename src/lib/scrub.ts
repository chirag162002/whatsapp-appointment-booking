// Removes personal data and one-time tokens before anything leaves for Sentry.
const RULES: [RegExp, string][] = [
  [/(?<![\w-])(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\w-])/g, "[phone]"],
  [/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]"],
  [/token_hash=[^&#\s"']+/g, "token_hash=[token]"],
];

export function scrub<T>(value: T): T {
  if (typeof value === "string") {
    return RULES.reduce((text, [pattern, mask]) => text.replace(pattern, mask), value as string) as T;
  }
  if (Array.isArray(value)) return value.map(scrub) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrub(v)])) as T;
  }
  return value;
}
