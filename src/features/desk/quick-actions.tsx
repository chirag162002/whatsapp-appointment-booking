"use client";

// One click moves a patient on; a bar offers to take it back.
import { createContext, use, useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { setStatus, undoStatus } from "./actions";
import { STATUS_LABELS, type Status } from "./status";

type Notice = { key: number; text: string; undoId?: string };
type Move = (id: string, name: string, to: Status) => void;

const Context = createContext<{ move: Move; busy: boolean }>({ move: () => {}, busy: false });
const SHOWN_MS = 10_000;

export function UndoProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, start] = useTransition();

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const show = useCallback((text: string, undoId?: string) => setNotice({ key: Date.now(), text, undoId }), []);
  const failed = "Not saved. Check the connection and try again.";

  const move: Move = (id, name, to) =>
    start(async () => {
      const form = new FormData();
      form.set("id", id);
      form.set("status", to);
      const result = await setStatus(null, form).catch(() => null);
      if (result?.ok) show(`${name}: ${STATUS_LABELS[to]}`, id);
      else show(result?.message ?? failed);
    });

  const undo = (id: string) =>
    start(async () => {
      const result = await undoStatus(id).catch(() => null);
      show(result?.message ?? failed);
    });

  return (
    <Context value={{ move, busy }}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-3 z-30 flex justify-center px-3">
        {notice && (
          <div
            key={notice.key}
            className="surface-overlay pointer-events-auto flex items-center gap-3 rounded-lg py-2 pr-2 pl-4 text-sm animate-in fade-in-0 slide-in-from-bottom-2"
          >
            <span>{notice.text}</span>
            {notice.undoId && (
              <Button type="button" variant="outline" disabled={busy} onClick={() => undo(notice.undoId!)}>
                Undo
              </Button>
            )}
          </div>
        )}
      </div>
    </Context>
  );
}

type Props = { id: string; name: string; to: Status; label: string; variant?: "default" | "outline" | "ghost" };

export function MoveButton({ id, name, to, label, variant }: Props) {
  const { move, busy } = use(Context);
  return (
    <Button type="button" variant={variant} disabled={busy} onClick={() => move(id, name, to)} aria-label={`${label}: ${name}`}>
      {label}
    </Button>
  );
}
