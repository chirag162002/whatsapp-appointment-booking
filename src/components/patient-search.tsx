"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { findPatients } from "@/features/patients/find";

type Hit = Awaited<ReturnType<typeof findPatients>>[number];

/** Ctrl/Cmd+K from anywhere. Arrows choose, Enter opens. */
type Props = {
  find?: (text: string) => Promise<Hit[]>;
  onPick?: (hit: Hit) => void;
  label?: string;
};

export function PatientSearch({ find = findPatients, onPick, label = "Search patient by name or phone" }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ for: string; hits: Hit[] | null }>({ for: "", hits: [] });
  const [at, setAt] = useState(0);
  const latest = useRef("");

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    latest.current = text;
    if (text.trim().length < 2) return;
    const timer = setTimeout(async () => {
      const hits = await find(text).catch(() => null);
      if (latest.current === text) {
        setResult({ for: text, hits });
        setAt(0);
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [text, find]);

  const short = text.trim().length < 2;
  const waiting = !short && result.for !== text;
  const hits = short || waiting ? [] : (result.hits ?? []);

  function go(hit: Hit) {
    setOpen(false);
    setText("");
    if (onPick) onPick(hit);
    else router.push(`/patients/${hit.id}`);
  }

  function keys(event: KeyboardEvent) {
    if (event.key === "ArrowDown") setAt((i) => Math.min(i + 1, hits.length - 1));
    else if (event.key === "ArrowUp") setAt((i) => Math.max(i - 1, 0));
    else if (event.key === "Enter" && hits[at]) go(hits[at]);
    else return;
    event.preventDefault();
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="flex h-9 max-w-md min-w-0 flex-1 items-center gap-2 rounded-md border bg-field px-3 text-sm text-muted-foreground max-md:min-h-11">
        <Search aria-hidden className="size-4 shrink-0" />
        <span className="truncate">{label}</span>
        <kbd className="ml-auto rounded-sm border px-1.5 font-sans text-xs max-md:hidden">Ctrl K</kbd>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-30 bg-black/30" />
        <Dialog.Popup className="surface-overlay fixed top-16 left-1/2 z-40 w-[min(34rem,calc(100vw-1.5rem))] -translate-x-1/2 rounded-lg p-2 outline-none data-open:animate-in data-open:fade-in-0">
          <Dialog.Title className="sr-only">Search patients</Dialog.Title>
          <input
            autoFocus
            role="combobox"
            aria-label="Patient name or phone"
            aria-expanded={hits.length > 0}
            aria-controls="patient-hits"
            aria-activedescendant={hits[at] ? `hit-${hits[at].id}` : undefined}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={keys}
            placeholder="Name or phone"
            className="h-11 w-full rounded-md border border-input bg-field px-3 text-sm"
          />
          <ul id="patient-hits" role="listbox" aria-label="Patients found" className="mt-2 flex flex-col">
            {hits.map((p, i) => (
              <li
                key={p.id}
                id={`hit-${p.id}`}
                role="option"
                aria-selected={i === at}
                onClick={() => go(p)}
                onMouseMove={() => setAt(i)}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md px-3 text-sm ${
                  i === at ? "bg-primary text-primary-foreground" : ""
                }`}
              >
                <span className="truncate font-medium">{p.name}</span>
                <span className="shrink-0">{p.phone}</span>
              </li>
            ))}
          </ul>
          <p role="status" className="px-3 py-2 text-[13px] text-muted-foreground">
            {short && "Type at least 2 letters or digits."}
            {waiting && "Searching…"}
            {!short && !waiting && result.hits === null && "Search did not work. Check the connection and type again."}
            {!short && !waiting && result.hits?.length === 0 && "No patient found."}
          </p>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
