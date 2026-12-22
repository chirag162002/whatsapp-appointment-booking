// Stored times are UTC; everything shown to people is Asia/Kolkata.
const formatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

export const formatDateTime = (value: string | Date) => formatter.format(new Date(value));

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** A date and time typed in India, as an instant. India has no daylight saving. */
export const istToIso = (date: string, time: string) =>
  new Date(`${date}T${time}:00+05:30`).toISOString();

/** The date in India, today's unless an instant is given, as YYYY-MM-DD. */
export const todayIst = (at = new Date()) => at.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export const formatTime = (value: string | Date) =>
  new Date(value).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
  });

/** YYYY-MM-DD moved by whole days. */
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The instants at which a day in India starts and ends. */
export const istDay = (date: string) => ({
  from: istToIso(date, "00:00"),
  to: istToIso(addDays(date, 1), "00:00"),
});
