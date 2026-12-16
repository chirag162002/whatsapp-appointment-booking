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

/** Today's date in India, as YYYY-MM-DD. */
export const todayIst = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
