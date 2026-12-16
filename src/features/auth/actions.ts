"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { failure, type ActionState } from "@/lib/action-state";
import { createClient } from "@/lib/db/server";

const credentials = z.object({ email: z.email(), password: z.string().min(1) });

export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = credentials.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Enter your email and password.");

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return failure(
      error.status === 429 ? "Too many attempts. Wait a few minutes." : "Wrong email or password.",
    );
  }
  const { data: level } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  // Logged once the code has been given.
  if (level?.nextLevel === "aal2") redirect("/mfa");
  await logSignIn(supabase);
  redirect("/");
}

async function logSignIn(supabase: Awaited<ReturnType<typeof createClient>>) {
  const logged = await supabase.rpc("log_admin_sign_in");
  if (logged.error) throw logged.error;
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

const invite = z.object({
  token_hash: z.string().min(1),
  type: z.enum(["invite", "recovery"]),
  password: z.string().min(10).max(72),
});

/** Uses the one-time link only on submit, so link previews cannot consume it. */
export async function acceptInvite(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = invite.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Use a password of at least 10 characters.");
  const { token_hash, type, password } = parsed.data;

  const supabase = await createClient();
  const verified = await supabase.auth.verifyOtp({ token_hash, type });
  if (verified.error) return failure("This link has expired or was already used. Ask for a new one.");
  const updated = await supabase.auth.updateUser({ password });
  if (updated.error) return failure("That password was not accepted. Ask for a new link.");
  redirect("/");
}

export type Enrolment = { factorId: string; qr: string; secret: string } | { error: string } | null;

/** Starts setting up an authenticator app. Nothing is on until a code is accepted. */
export async function startSecondStep(): Promise<Enrolment> {
  const supabase = await createClient();
  // A half-finished earlier try would block a new one.
  const listed = await supabase.auth.mfa.listFactors();
  for (const factor of listed.data?.all.filter((f) => f.status === "unverified") ?? []) {
    await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
  if (error) return { error: "Could not start. Sign in again and retry." };
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

const code = z.object({ factorId: z.uuid(), code: z.string().trim().regex(/^\d{6}$/) });

export async function verifySecondStep(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = code.safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Enter the 6-digit code.");
  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify(parsed.data);
  if (error) {
    return failure(error.status === 429 ? "Too many attempts. Wait a few minutes." : "That code is not right.");
  }
  await logSignIn(supabase);
  redirect("/");
}

export async function turnOffSecondStep(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = z.object({ factorId: z.uuid(), sure: z.literal("on") }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return failure("Tick the box first.");
  const supabase = await createClient();
  const { data: admin } = await supabase.from("platform_admins").select("user_id");
  if (admin?.length) return failure("Platform admins must keep two-step sign-in.");
  const { error } = await supabase.auth.mfa.unenroll({ factorId: parsed.data.factorId });
  if (error) return failure("Could not turn it off.");
  redirect("/");
}
