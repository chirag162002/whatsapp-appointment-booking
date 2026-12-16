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
  SLOT_TAKEN: "That time was just taken. Choose another.",
  SESSION_FULL: "No tokens are left in that queue.",
  NOT_A_SLOT: "That time is no longer open. Choose another.",
  NOT_OFFERED: "This doctor does not offer that service.",
  SAME_TIME: "That is the time it is already booked for.",
  BAD_STATUS_CHANGE: "This appointment has already moved on. Reload to see it.",
  NOT_TODAY: "Only today's appointments can be checked in.",
  TOO_EARLY: "It is too early to mark a no-show.",
  BAD_PHONE: "Check the phone number.",
  PHONE_IN_USE: "Another record already uses that number.",
  OUTSIDE_WINDOW: "More than 24 hours since they wrote. Only templates can be sent.",
  BAD_MESSAGE: "Check the message text.",
  STALE: "The appointment has changed, so this message is out of date.",
  BAD_DATE: "Choose a date after today.",
  NO_AUDIENCE: "No one has agreed to offers and news.",
  ALREADY_SENT: "That message was already sent in the last day.",
  ALREADY_INVOICED: "That period is already invoiced.",
  HAS_UPCOMING: "Cancel their upcoming appointments first.",
  CANNOT_UNDO: "It is too late to undo, or someone else has changed it since.",
  BAD_AMOUNT: "Check the amount: it is more than what is due, or than what can be refunded.",
  NO_RAZORPAY: "Razorpay is not connected.",
  NOTHING_DUE: "Nothing is due.",
  GUARDIAN_REQUIRED: "For a child, confirm that an adult parent or guardian agreed.",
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
  if (error.message.includes("no_double_booking")) return failure(MESSAGES.SLOT_TAKEN!);
  if (error.code === "23P01") return failure("These hours overlap other hours for this doctor.");
  if (error.code === "42501") return failure(MESSAGES.FORBIDDEN!);
  throw error;
}
