"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Choice = { id: string; title: string; description?: string };
type Message = {
  id: number;
  direction: "in" | "out";
  body: string;
  status: string;
  wa_message_id: string | null;
  buttons: string[];
  payload: {
    interactive?: {
      action?: {
        buttons?: { reply: Choice }[];
        sections?: { rows: Choice[] }[];
      };
    };
  };
};

const choicesOf = (m: Message) => {
  const action = m.payload.interactive?.action;
  return action?.buttons?.map((b) => b.reply) ?? action?.sections?.flatMap((s) => s.rows) ?? [];
};

/** A phone screen that talks to the bot through the same code as real messages. */
export function Simulator({ clinic }: { clinic: string }) {
  const [phone, setPhone] = useState("919876500001");
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function call(body?: object) {
    setBusy(true);
    setError("");
    const response = body
      ? await fetch("/api/dev/simulator", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phone, ...body }),
        })
      : await fetch(`/api/dev/simulator?phone=${encodeURIComponent(phone)}`);
    if (response.ok) setMessages(await response.json());
    else setError(response.status === 422 ? "Use 91 followed by 10 digits." : "Something failed.");
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    setDraft("");
    void call({ text: draft.trim() });
  }

  const last = messages.findLast((m) => m.direction === "out");

  return (
    <main className="mx-auto flex max-w-md flex-col gap-3 p-4">
      <h1 className="text-2xl font-bold tracking-tight">WhatsApp simulator</h1>
      <p className="text-sm text-muted-foreground">Chatting with {clinic}. Nothing is sent to anyone.</p>
      <div className="flex gap-2">
        <Input
          aria-label="Patient phone"
          value={phone}
          onChange={(e) => {
            setPhone(e.target.value);
            setMessages([]);
          }}
        />
        <Button type="button" variant="outline" onClick={() => call()} disabled={busy}>
          Load chat
        </Button>
      </div>
      <ol aria-label="Chat" className="flex flex-col gap-2 surface p-3 text-sm">
        {messages.length === 0 && <li className="text-muted-foreground">Say hi to begin.</li>}
        {messages.map((m) => (
          <li key={m.id} className={m.direction === "in" ? "self-end" : "self-start"}>
            <div className={`rounded-lg px-3 py-2 whitespace-pre-wrap break-words ${m.direction === "in" ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
              {m.body.split(/(https?:\/\/\S+)/).map((part, i) =>
                i % 2 ? (
                  <a key={i} href={part} target="_blank" rel="noreferrer" className="underline">
                    {part}
                  </a>
                ) : (
                  part
                ),
              )}
            </div>
            {m.buttons.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {m.buttons.map((label) => (
                  <Button
                    key={label}
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => call({ button: { text: label, context: m.wa_message_id } })}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            )}
            {m === last && (
              <div className="mt-1 flex flex-wrap gap-1">
                {choicesOf(m).map((c) => (
                  <Button
                    key={c.id}
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => call({ choice: { id: c.id, title: c.title } })}
                  >
                    {c.title}
                  </Button>
                ))}
              </div>
            )}
          </li>
        ))}
      </ol>
      <div className="flex gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => call({ forward: 0 })}>
          Send what is due
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => call({ forward: 24 })}>
          Skip 24 hours ahead
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <form onSubmit={submit} className="flex gap-2">
        <Input aria-label="Message" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <Button type="submit" disabled={busy}>
          Send
        </Button>
      </form>
    </main>
  );
}
