// Bot text and the WhatsApp message shapes, with Meta's length limits applied.
import en from "../../../messages/en.json";
import hi from "../../../messages/hi.json";
import type { Payload } from "@/lib/whatsapp/client";

export type Language = "en" | "hi";
export type Key = keyof typeof en;
const STRINGS: Record<Language, Record<Key, string>> = { en, hi };

export function t(language: Language, key: Key, vars: Record<string, string | number> = {}) {
  return STRINGS[language][key].replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ""));
}

// Names typed by clinics can be longer than WhatsApp allows.
const clip = (text: string, max: number) =>
  [...text].length > max ? `${[...text].slice(0, max - 1).join("")}…` : text;

export const text = (body: string): Payload => ({
  type: "text",
  text: { body: clip(body, 4096), preview_url: false },
});

export type Choice = { id: string; title: string; description?: string };

export const buttons = (body: string, choices: Choice[]): Payload => ({
  type: "interactive",
  interactive: {
    type: "button",
    body: { text: clip(body, 1024) },
    action: {
      buttons: choices.slice(0, 3).map((c) => ({
        type: "reply",
        reply: { id: c.id, title: clip(c.title, 20) },
      })),
    },
  },
});

const ROWS = 10;

/** A list of up to 10 rows; a longer one pages through a "More" row. */
export function list(
  language: Language,
  body: string,
  choices: Choice[],
  page = 0,
  button = t(language, "list.choose"),
): Payload {
  let rows = choices;
  if (choices.length > ROWS) {
    const size = ROWS - 1;
    const pages = Math.ceil(choices.length / size);
    const at = page % pages;
    rows = [
      ...choices.slice(at * size, (at + 1) * size),
      { id: `more:${(at + 1) % pages}`, title: t(language, "list.more") },
    ];
  }
  return {
    type: "interactive",
    interactive: {
      type: "list",
      body: { text: clip(body, 4096) },
      action: {
        button: clip(button, 20),
        sections: [
          {
            rows: rows.map((r) => ({
              id: r.id,
              title: clip(r.title, 24),
              ...(r.description && { description: clip(r.description, 72) }),
            })),
          },
        ],
      },
    },
  };
}

export const flow = (body: string, button: string, flowId: string, token: string): Payload => ({
  type: "interactive",
  interactive: {
    type: "flow",
    body: { text: clip(body, 1024) },
    action: {
      name: "flow",
      parameters: {
        flow_message_version: "3",
        flow_id: flowId,
        flow_token: token,
        flow_cta: clip(button, 30),
        // The endpoint decides the first screen.
        flow_action: "data_exchange",
      },
    },
  },
});

/** What a person would read in a message, for history and the simulator. */
export function preview(payload: Payload): string {
  const interactive = payload.interactive as { body?: { text: string } } | undefined;
  const plain = payload.text as { body: string } | undefined;
  const template = payload.template as { name: string } | undefined;
  return plain?.body ?? interactive?.body?.text ?? template?.name ?? "";
}
