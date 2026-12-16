import type { requireMember } from "@/lib/auth";

export type Membership = Awaited<ReturnType<typeof requireMember>>["membership"];

/** Hides the button; the database function makes the real check. */
export const canRefund = (m: Membership) => m.role === "owner" || (m.role === "receptionist" && m.can_refund);
