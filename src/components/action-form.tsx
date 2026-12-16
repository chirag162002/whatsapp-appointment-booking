"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";

type Props = {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  submit: string;
  variant?: "default" | "outline" | "destructive";
  className?: string;
  children?: ReactNode;
};

/** A form that shows the action's result and, if any, a link to copy. */
export function ActionForm({ action, submit, variant, className, children }: Props) {
  const [state, formAction, pending] = useActionState(action, null);

  return (
    <form action={formAction} className={className ?? "flex flex-col gap-3"}>
      {children}
      <Button type="submit" variant={variant} disabled={pending}>
        {pending ? "Please wait…" : submit}
      </Button>
      {state?.message && (
        <p
          role="status"
          className={state.ok ? "text-sm text-muted-foreground" : "text-sm text-destructive"}
        >
          {state.message}
        </p>
      )}
      {state?.link && (
        <div className="flex gap-2">
          <input
            readOnly
            aria-label="One-time link"
            value={state.link}
            className="min-w-0 flex-1 rounded-md border px-2 py-1 text-xs"
            onFocus={(e) => e.currentTarget.select()}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => navigator.clipboard.writeText(state.link!)}
          >
            Copy
          </Button>
        </div>
      )}
    </form>
  );
}
