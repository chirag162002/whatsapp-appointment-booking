// Stored times are UTC; everything shown to people is Asia/Kolkata.
const formatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

export const formatDateTime = (value: string | Date) => formatter.format(new Date(value));
