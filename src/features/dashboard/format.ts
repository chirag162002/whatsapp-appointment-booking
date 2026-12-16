import { WEEK_START } from "./sample";

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatPaise = (paise: number) => rupees.format(paise / 100);

export const hourLabel = (hour: number) => `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`;

/** A day of the sample calendar, counted from its Monday. */
export function dayParts(offset: number) {
  const date = new Date(WEEK_START + offset * 86_400_000);
  const part = (options: Intl.DateTimeFormatOptions) => date.toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
  return {
    weekday: part({ weekday: "short" }),
    dayMonth: part({ day: "2-digit", month: "short" }),
    full: part({ weekday: "short", day: "2-digit", month: "short", year: "numeric" }),
    month: date.getUTCMonth(),
    date: date.getUTCDate(),
  };
}
