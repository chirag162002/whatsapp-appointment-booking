// The form's layout, uploaded to each clinic's WhatsApp account. Meta requires
// an example for every value the endpoint supplies.
const options = {
  type: "array",
  items: {
    type: "object",
    properties: { id: { type: "string" }, title: { type: "string" }, description: { type: "string" } },
  },
  __example__: [{ id: "1", title: "Example" }],
};
const string = { type: "string", __example__: "example" };

const pick = (name: string, label: string, source: string) => ({
  type: "RadioButtonsGroup",
  name,
  label,
  required: true,
  "data-source": `\${data.${source}}`,
});

const next = (label: string, payload: Record<string, string>) => ({
  type: "Footer",
  label,
  "on-click-action": { name: "data_exchange", payload },
});

const screen = (id: string, title: string, data: object, children: object[], terminal = false) => ({
  id,
  title,
  data,
  ...(terminal && { terminal: true, success: true }),
  layout: { type: "SingleColumnLayout", children },
});

export const FLOW_JSON = {
  version: "7.3",
  data_api_version: "3.0",
  routing_model: { BRANCH_DOCTOR: ["DATE"], DATE: ["SLOT"], SLOT: ["CONFIRM"], CONFIRM: [] },
  screens: [
    screen("BRANCH_DOCTOR", "Doctor", { choices: options }, [
      pick("choice", "Doctor", "choices"),
      next("Continue", { choice: "${form.choice}" }),
    ]),
    screen("DATE", "Date", { choice: string, dates: options }, [
      pick("date", "Date", "dates"),
      next("Continue", { choice: "${data.choice}", date: "${form.date}" }),
    ]),
    screen("SLOT", "Time", { choice: string, date: string, times: options }, [
      pick("start", "Time", "times"),
      next("Continue", { choice: "${data.choice}", date: "${data.date}", start: "${form.start}" }),
    ]),
    screen(
      "CONFIRM",
      "Confirm",
      { choice: string, hold_id: string, summary: string },
      [
        { type: "TextBody", text: "${data.summary}" },
        next("Confirm", { choice: "${data.choice}", hold_id: "${data.hold_id}" }),
      ],
      true,
    ),
  ],
};
