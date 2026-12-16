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
  const logged = await supabase.rpc("log_admin_sign_in");
  if (logged.error) throw logged.error;
  redirect("/");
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
