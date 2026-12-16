"use client";

import { useSyncExternalStore } from "react";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { acceptInvite } from "@/features/auth/actions";

const subscribe = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

export default function InvitePage() {
  // The token is in the URL fragment, which only the browser can read.
  const hash = useSyncExternalStore(subscribe, () => window.location.hash.slice(1), () => "");
  const params = new URLSearchParams(hash);
  const token = params.get("token_hash");

  return (
    <main className="surface mx-auto mt-[12vh] flex w-[min(24rem,calc(100%-2rem))] flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold tracking-tight">Set your password</h1>
      {token ? (
        <ActionForm action={acceptInvite} submit="Save and continue">
          <input type="hidden" name="token_hash" value={token} />
          <input type="hidden" name="type" value={params.get("type") ?? "invite"} />
          <Field
            label="New password (at least 10 characters)"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={10}
            required
          />
        </ActionForm>
      ) : (
        <p>This link is incomplete. Ask for a new one.</p>
      )}
    </main>
  );
}
