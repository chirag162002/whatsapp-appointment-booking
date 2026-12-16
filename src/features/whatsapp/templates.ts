// Templates submitted to each clinic's account. Utility ones never carry offers,
// or Meta reclassifies them as marketing.
import type { Language } from "@/features/bot/replies";
import type { Payload } from "@/lib/whatsapp/client";

/** What a tapped template button means, and how it reads in each language. */
export const BUTTONS = {
  confirm: { en: "Confirm", hi: "पक्का है" },
  resched: { en: "Reschedule", hi: "समय बदलें" },
  cancel: { en: "Cancel", hi: "रद्द करें" },
  again: { en: "Book again", hi: "फिर बुक करें" },
  book: { en: "Book", hi: "बुक करें" },
  stop: { en: "Stop", hi: "बंद करें" },
} satisfies Record<string, Record<Language, string>>;
export type Action = keyof typeof BUTTONS;

export const actionOf = (label: string) =>
  (Object.keys(BUTTONS) as Action[]).find((a) => Object.values(BUTTONS[a]).includes(label));

type Template = {
  name: string;
  category?: "MARKETING";
  example: string[];
  body: { en: string; hi: string };
  buttons?: Action[];
};

/** Third-party figure for one marketing message with GST, not Meta's rate card. */
export const MARKETING_PAISE = 101;

export const TEMPLATES: Template[] = [
  {
    name: "appt_confirmation",
    example: ["Asha", "Dr Rao", "12 Jan", "10:30 am", "MG Road"],
    body: {
      en: "Hello {{1}}, your appointment with {{2}} is booked for {{3}} at {{4}}, {{5}} branch.",
      hi: "नमस्ते {{1}}, {{2}} के साथ आपका अपॉइंटमेंट {{3}} को {{4}} बजे, {{5}} शाखा में बुक है।",
    },
    buttons: ["resched", "cancel"],
  },
  {
    name: "appt_reminder_24h",
    example: ["Asha", "Dr Rao", "12 Jan", "10:30 am", "MG Road"],
    body: {
      en: "Hello {{1}}, a reminder of your appointment with {{2}} on {{3}} at {{4}}, {{5}} branch.",
      hi: "नमस्ते {{1}}, {{2}} के साथ {{3}} को {{4}} बजे, {{5}} शाखा में आपके अपॉइंटमेंट की याद दिलाते हैं।",
    },
    buttons: ["confirm", "resched", "cancel"],
  },
  {
    name: "appt_reminder_2h",
    example: ["Asha", "Dr Rao", "10:30 am", "https://maps.example.com/clinic"],
    body: {
      en: "Hello {{1}}, you are due to see {{2}} today at {{3}}. Directions: {{4}} See you soon.",
      hi: "नमस्ते {{1}}, आज {{3}} बजे आपको {{2}} से मिलना है। रास्ता: {{4}} जल्द मिलते हैं।",
    },
  },
  {
    name: "appt_delay",
    example: ["Asha", "Dr Rao", "20 minutes", "10:50 am"],
    body: {
      en: "Hello {{1}}, {{2}} is running late by {{3}}. Your new expected time is {{4}}. Thank you for waiting.",
      hi: "नमस्ते {{1}}, {{2}} {{3}} की देरी से चल रहे हैं। आपका नया अनुमानित समय {{4}} है। प्रतीक्षा के लिए धन्यवाद।",
    },
    buttons: ["resched"],
  },
  {
    name: "appt_cancelled",
    example: ["Asha", "Dr Rao", "12 Jan"],
    body: {
      en: "Hello {{1}}, your appointment with {{2}} on {{3}} has been cancelled.",
      hi: "नमस्ते {{1}}, {{3}} को {{2}} के साथ आपका अपॉइंटमेंट रद्द हो गया है।",
    },
    buttons: ["again"],
  },
  {
    name: "appt_rescheduled",
    example: ["Asha", "Dr Rao", "13 Jan", "11:00 am"],
    body: {
      en: "Hello {{1}}, your appointment with {{2}} has been moved to {{3}} at {{4}}.",
      hi: "नमस्ते {{1}}, {{2}} के साथ आपका अपॉइंटमेंट अब {{3}} को {{4}} बजे है।",
    },
  },
  {
    name: "payment_link",
    example: ["Asha", "\u20b9500.00", "https://rzp.io/i/example"],
    body: {
      en: "Hello {{1}}, you can pay {{2}} for your appointment here: {{3}} Thank you.",
      hi: "नमस्ते {{1}}, अपने अपॉइंटमेंट के {{2}} यहाँ जमा कर सकते हैं: {{3}} धन्यवाद।",
    },
  },
  {
    name: "payment_receipt",
    example: ["Asha", "\u20b9500.00", "12"],
    body: {
      en: "Hello {{1}}, we received {{2}}. Your receipt number is {{3}}. Thank you.",
      hi: "नमस्ते {{1}}, हमें {{2}} मिल गए हैं। आपकी रसीद संख्या {{3}} है। धन्यवाद।",
    },
  },
  {
    name: "followup_reminder",
    example: ["Asha", "Dr Rao", "12 Jan"],
    body: {
      en: "Hello {{1}}, {{2}} asked you to visit again around {{3}}. You can book a time below.",
      hi: "नमस्ते {{1}}, {{2}} ने आपको {{3}} के आसपास फिर आने को कहा था। नीचे से समय बुक कर सकते हैं।",
    },
    buttons: ["book"],
  },
  {
    name: "clinic_update",
    category: "MARKETING",
    example: ["Sunrise Clinic", "We are now open on Sundays."],
    body: {
      en: "News from {{1}}: {{2}} Reply STOP to stop these messages.",
      hi: "{{1}} की ओर से सूचना: {{2}} ये संदेश बंद करने के लिए STOP भेजें।",
    },
    buttons: ["book", "stop"],
  },
];

/** The request body Meta expects for one language of a template. */
export function templateRequest(template: Template, language: Language) {
  return {
    name: template.name,
    language,
    category: template.category ?? "UTILITY",
    components: [
      { type: "BODY", text: template.body[language], example: { body_text: [template.example] } },
      ...(template.buttons
        ? [
            {
              type: "BUTTONS",
              buttons: template.buttons.map((b) => ({ type: "QUICK_REPLY", text: BUTTONS[b][language] })),
            },
          ]
        : []),
    ],
  };
}

const find = (name: string) => TEMPLATES.find((t) => t.name === name)!;

export const buttonLabels = (name: string, language: Language) =>
  (find(name).buttons ?? []).map((b) => BUTTONS[b][language]);

/** A filled template: what is sent to Meta, and what a person would read. */
export function templateMessage(name: string, language: Language, values: string[]) {
  // Meta refuses empty values and, in template values, line breaks and runs of spaces.
  const clean = values.map((v) => v.replace(/\s+/g, " ").trim() || "-");
  const payload: Payload = {
    type: "template",
    template: {
      name,
      language: { code: language },
      components: [{ type: "body", parameters: clean.map((text) => ({ type: "text", text })) }],
    },
  };
  const body = find(name).body[language].replace(/\{\{(\d+)\}\}/g, (_, n) => clean[Number(n) - 1] ?? "");
  return { payload, body };
}
