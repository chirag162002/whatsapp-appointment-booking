// Demo data for the dashboard design review. Nothing here is read from or written to the database.

export const CLINICS = ["Sanjeevani Clinic, Indiranagar", "Sanjeevani Clinic, Koramangala"];
export const USER = { initials: "MI", name: "Dr Meera Iyer" };

export type VisitType = "Consultation" | "Follow-up" | "Check-up";

export type Visit = {
  id: string;
  /** 0 = Monday of the sample week. */
  day: number;
  /** Start hour, 24-hour clock, Asia/Kolkata. */
  hour: number;
  short: string;
  name: string;
  type: VisitType;
  status: "Booked" | "Checked in" | "With doctor" | "Completed";
  age: number;
  sex: "Female" | "Male";
  code: string;
  phone: string;
  room: string;
  doctor: string;
  /** Written by staff about the booking. Never symptoms or diagnosis. */
  reason: string;
  note: string;
};

/** Monday 14 December 2026. */
export const WEEK_START = Date.UTC(2026, 11, 14);
export const TODAY = 2;
export const HOURS = [9, 10, 11, 12, 13, 14, 15, 16, 17];
export const LUNCH = 13;

type Seed = [number, number, string, VisitType, number, "F" | "M"];
const SEEDS: Seed[] = [
  [0, 9, "Priya Sharma", "Check-up", 34, "F"],
  [0, 11, "Rohit Verma", "Consultation", 41, "M"],
  [0, 14, "Ananya Reddy", "Follow-up", 29, "F"],
  [0, 16, "Sanjay Das", "Consultation", 52, "M"],
  [1, 10, "Kavya Nambiar", "Follow-up", 26, "F"],
  [1, 12, "Deepak Joshi", "Consultation", 47, "M"],
  [1, 15, "Farida Shaikh", "Check-up", 38, "F"],
  [2, 10, "Imran Qureshi", "Consultation", 36, "M"],
  [2, 11, "Lakshmi Menon", "Check-up", 58, "F"],
  [2, 15, "Vikram Singh", "Follow-up", 44, "M"],
  [2, 17, "Neha Kulkarni", "Check-up", 31, "F"],
  [3, 9, "Harpreet Kaur", "Check-up", 33, "F"],
  [3, 11, "Suresh Gupta", "Follow-up", 63, "M"],
  [3, 14, "Meena Pillai", "Consultation", 49, "F"],
  [3, 16, "Arvind Rao", "Follow-up", 55, "M"],
  [4, 9, "Divya Bhat", "Follow-up", 27, "F"],
  [4, 11, "Karan Malhotra", "Consultation", 39, "M"],
  [4, 12, "Vivek Patel", "Check-up", 45, "M"],
  [4, 14, "Bhavna Ellis", "Check-up", 51, "F"],
  [4, 15, "Manoj Tiwari", "Consultation", 60, "M"],
  [4, 17, "Fatima Ansari", "Consultation", 24, "F"],
  [5, 10, "Nikhil Sen", "Consultation", 30, "M"],
];

export const VISITS: Visit[] = SEEDS.map(([day, hour, name, type, age, sex], i) => ({
  id: String(i + 1),
  day,
  hour,
  name,
  short: `${name[0]}. ${name.split(" ")[1]}`,
  type,
  status: day < TODAY ? "Completed" : day === TODAY && hour <= 11 ? "Checked in" : "Booked",
  age,
  sex: sex === "F" ? "Female" : "Male",
  code: `PT-${10420 + i}`,
  phone: `+91 98000 ${String(10001 + i * 37).slice(0, 5)}`,
  room: `Room ${1 + (i % 3)}`,
  doctor: i % 2 ? "Dr Arjun Nair" : "Dr Meera Iyer",
  reason: type === "Follow-up" ? "Follow-up on the last visit" : type === "Check-up" ? "Yearly check-up" : "New consultation",
  note: "Prefers a call before any change of time.",
}));

export const STATS = {
  appointments: { value: 128, change: 12 },
  patients: { value: 3842, change: 4 },
  revenuePaise: { value: 24_850_000, change: 8 },
  rooms: { value: 78, change: 6 },
};

export const LISTS = {
  Recent: [
    ["Priya Sharma", "F, 34", "Checked in"],
    ["Imran Qureshi", "M, 36", "With doctor"],
    ["Rohit Verma", "M, 41", "Booked"],
    ["Ananya Reddy", "F, 29", "Follow-up due"],
    ["Suresh Gupta", "M, 63", "Checked in"],
  ],
  "Follow-ups": [
    ["Kavya Nambiar", "Due 18 Dec", "Follow-up due"],
    ["Arvind Rao", "Due 19 Dec", "Follow-up due"],
    ["Divya Bhat", "Due 21 Dec", "Follow-up due"],
  ],
  "At risk": [
    ["Deepak Joshi", "Missed 2 visits", "Missed"],
    ["Manoj Tiwari", "Follow-up 9 days late", "Missed"],
  ],
} as const;

/** Money received each week, in paise, oldest first. */
export const REVENUE = [
  ["26 Oct", 18_200_000],
  ["02 Nov", 19_400_000],
  ["09 Nov", 21_100_000],
  ["16 Nov", 20_600_000],
  ["23 Nov", 22_300_000],
  ["30 Nov", 23_900_000],
  ["07 Dec", 23_000_000],
  ["14 Dec", 24_850_000],
] as const;

export const ROOMS = [
  ["Room 1", true],
  ["Room 2", true],
  ["Room 3", true],
  ["Room 4", false],
  ["Room 5", false],
  ["Procedure", true],
] as const;
