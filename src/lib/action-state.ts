/** What a form action returns to the form that called it. */
export type ActionState = {
  ok: boolean;
  message?: string;
  link?: string;
  /** The form should offer "Save anyway". */
  confirm?: boolean;
} | null;

const MESSAGES: Record<string, string> = {
  FORBIDDEN: "You do not have permission to do that.",
  CLINIC_SUSPENDED: "This clinic is suspended, so changes are disabled.",
  LAST_OWNER: "A clinic needs at least one active owner.",
  ALREADY_MEMBER: "That person is already on the staff list.",
  PENDING_ELSEWHERE:
    "That email has an unused invite at another clinic. Ask them to open it first.",
  NOT_FOUND: "Not found.",
};

export const success = (message: string, link?: string): ActionState => ({
  ok: true,
  message,
  link,
});

export const failure = (message: string): ActionState => ({ ok: false, message });

/** Turns a database error into safe text. Unknown errors are reported, not shown. */
export function fromDbError(error: { message: string; code?: string }): ActionState {
  const known = MESSAGES[error.message];
  if (known) return failure(known);
  if (error.code === "23505") return failure("That already exists.");
  if (error.code === "23P01") return failure("These hours overlap other hours for this doctor.");
  if (error.code === "42501") return failure(MESSAGES.FORBIDDEN!);
  throw error;
}
