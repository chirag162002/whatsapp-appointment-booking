/** An Indian mobile typed any usual way, or an international number with "+". E.164, or null. */
export function normalizePhone(input: string): string | null {
  const text = input.replace(/[\s\-()]/g, "");
  const indian = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(text);
  if (indian) return `+91${indian[1]}`;
  // +91 that did not match above is a wrong Indian number, not a foreign one.
  return /^\+(?!91)[1-9]\d{7,14}$/.test(text) ? text : null;
}
