import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import hi from "../../../messages/hi.json";
import { list, t, type Key } from "./replies";

const BUTTONS: Key[] = [
  "consent.agree", "consent.no", "button.menu", "button.human", "age.adult", "age.child", "yes", "no",
  "confirm.ok", "confirm.change", "appt.reschedule", "appt.cancel", "family.add", "menu.button",
  "list.choose",
];
const ROWS: Key[] = [
  "menu.book", "menu.mine", "menu.info", "menu.family", "menu.human", "menu.lang", "list.more",
  "who.new", "relation.self", "relation.spouse", "relation.child", "relation.parent", "relation.other",
];

describe("bot text", () => {
  it("has every key in both languages, with the same placeholders", () => {
    expect(Object.keys(hi)).toEqual(Object.keys(en));
    for (const key of Object.keys(en) as Key[]) {
      expect(hi[key].match(/\{\w+\}/g)?.sort(), key).toEqual(en[key].match(/\{\w+\}/g)?.sort());
    }
  });

  it.each(["en", "hi"] as const)("fits WhatsApp's button and row limits in %s", (language) => {
    for (const key of BUTTONS) expect(t(language, key).length, key).toBeLessThanOrEqual(20);
    for (const key of ROWS) expect(t(language, key).length, key).toBeLessThanOrEqual(24);
  });

  it("pages long lists so every row can be reached", () => {
    const choices = Array.from({ length: 23 }, (_, i) => ({ id: `${i}`, title: `Row ${i}` }));
    const rows = (page: number) =>
      (list("en", "b", choices, page).interactive as { action: { sections: { rows: { id: string }[] }[] } })
        .action.sections[0]!.rows.map((r) => r.id);
    expect(rows(0)).toHaveLength(10);
    expect(rows(0).at(-1)).toBe("more:1");
    expect(rows(2)).toEqual(["18", "19", "20", "21", "22", "more:0"]);
  });
});
