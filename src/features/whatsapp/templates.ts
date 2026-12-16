// Templates submitted to each clinic's account. Utility only, never with offers,
// or Meta reclassifies them as marketing. Sending them starts in Phase 5.
type Template = {
  name: string;
  example: string[];
  body: { en: string; hi: string };
  buttons?: { en: string[]; hi: string[] };
};

export const TEMPLATES: Template[] = [
  {
    name: "appt_confirmation",
    example: ["Asha", "Dr Rao", "12 Jan", "10:30 am", "MG Road"],
    body: {
      en: "Hello {{1}}, your appointment with {{2}} is booked for {{3}} at {{4}}, {{5}} branch.",
      hi: "नमस्ते {{1}}, {{2}} के साथ आपका अपॉइंटमेंट {{3}} को {{4}} बजे, {{5}} शाखा में बुक है।",
    },
    buttons: { en: ["Reschedule", "Cancel"], hi: ["समय बदलें", "रद्द करें"] },
  },
  {
    name: "appt_reminder_24h",
    example: ["Asha", "Dr Rao", "12 Jan", "10:30 am", "MG Road"],
    body: {
      en: "Hello {{1}}, a reminder of your appointment with {{2}} on {{3}} at {{4}}, {{5}} branch.",
      hi: "नमस्ते {{1}}, {{2}} के साथ {{3}} को {{4}} बजे, {{5}} शाखा में आपके अपॉइंटमेंट की याद दिलाते हैं।",
    },
    buttons: { en: ["Confirm", "Reschedule", "Cancel"], hi: ["पक्का है", "समय बदलें", "रद्द करें"] },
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
    buttons: { en: ["Reschedule"], hi: ["समय बदलें"] },
  },
  {
    name: "appt_cancelled",
    example: ["Asha", "Dr Rao", "12 Jan"],
    body: {
      en: "Hello {{1}}, your appointment with {{2}} on {{3}} has been cancelled.",
      hi: "नमस्ते {{1}}, {{3}} को {{2}} के साथ आपका अपॉइंटमेंट रद्द हो गया है।",
    },
    buttons: { en: ["Book again"], hi: ["फिर बुक करें"] },
  },
  {
    name: "appt_rescheduled",
    example: ["Asha", "Dr Rao", "13 Jan", "11:00 am"],
    body: {
      en: "Hello {{1}}, your appointment with {{2}} has been moved to {{3}} at {{4}}.",
      hi: "नमस्ते {{1}}, {{2}} के साथ आपका अपॉइंटमेंट अब {{3}} को {{4}} बजे है।",
    },
  },
];

/** The request body Meta expects for one language of a template. */
export function templateRequest(template: Template, language: "en" | "hi") {
  return {
    name: template.name,
    language,
    category: "UTILITY",
    components: [
      { type: "BODY", text: template.body[language], example: { body_text: [template.example] } },
      ...(template.buttons
        ? [{ type: "BUTTONS", buttons: template.buttons[language].map((text) => ({ type: "QUICK_REPLY", text })) }]
        : []),
    ],
  };
}
