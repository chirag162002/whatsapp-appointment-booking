const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatPaise = (paise: number) => rupees.format(paise / 100);

export const hourLabel = (hour: number) => `${hour % 12 || 12}:00 ${hour < 12 ? "AM" : "PM"}`;

export const istHour = (at: string) =>
  Number(new Date(at).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).slice(0, 2));

/** The parts of a calendar date (yyyy-mm-dd), which has no time zone of its own. */
export function dayParts(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  const part = (options: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", { timeZone: "UTC", ...options });
  return {
    weekday: part({ weekday: "short" }),
    dayMonth: part({ day: "2-digit", month: "short" }),
    full: part({ weekday: "short", day: "2-digit", month: "short", year: "numeric" }),
    monthYear: part({ month: "long", year: "numeric" }),
    date: d.getUTCDate(),
  };
}

const TONES = ["bg-green-soft text-completed", "bg-violet-soft text-with-doctor", "bg-blue-soft text-booked"];

/** A steady colour per service; the name is always written too. */
export function toneOf(service: string) {
  if (/follow/i.test(service)) return TONES[1]!;
  return TONES[[...service].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TONES.length]!;
}
