"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  type FormEvent,
  type ReactNode,
} from "react";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";

type Props = {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  submit: string;
  variant?: "default" | "outline" | "destructive";
  className?: string;
  /** Clear the fields after a successful save (for "add" forms). */
  reset?: boolean;
  children?: ReactNode;
};

/** A form that shows the action's result and, if any, a link to copy. */
export function ActionForm({ action, submit, variant, className, reset, children }: Props) {
  const [state, formAction, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (reset && state?.ok) ref.current?.reset();
  }, [reset, state]);

  // Submitting by hand stops React clearing the fields when a save is refused.
  // `action` stays so a submit before the page is ready is still a safe POST.
  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form
      ref={ref}
      action={formAction}
      onSubmit={onSubmit}
      className={className ?? "flex flex-col gap-3"}
    >
      {children}
      {state?.confirm && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="confirm" value="true" /> Save anyway
        </label>
      )}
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
