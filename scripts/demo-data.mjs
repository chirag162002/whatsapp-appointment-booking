// A made-up clinic with a day of appointments, for looking at screens.
// Usage: npm run demo:data   (local database only)
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key, SUPABASE_DB_URL: dbUrl } = process.env;
if (!url?.startsWith("http://127.0.0.1") || !dbUrl) {
  console.error("Demo data goes into the local database only.");
  process.exit(1);
}
export const DEMO = { email: "owner@demo.example.test", password: "demo-clinic-local-only" };

const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
const id = async (sql, params) => (await db.query(`${sql} returning id`, params)).rows[0].id;

const admin = createClient(url, key, { auth: { persistSession: false } });
const made = await admin.auth.admin.createUser({ ...DEMO, email_confirm: true });
if (made.error && made.error.code !== "email_exists") throw made.error;
const owner = made.data.user?.id ?? (await db.query("select id from auth.users where email = $1", [DEMO.email])).rows[0].id;

// A new clinic each run, so the day is always today. Older demo ones are switched off.
await db.query("update public.memberships set active = false where user_id = $1", [owner]);
const clinic = await id("insert into public.clinics (name, slug) values ($1, $2)", [
  "Sanjeevani Clinic (demo data)",
  `demo-${Date.now()}`,
]);
await db.query("insert into public.memberships (clinic_id, user_id, role) values ($1, $2, 'owner')", [clinic, owner]);
const branch = await id("insert into public.branches (clinic_id, name, phone) values ($1, 'Indiranagar', '080 4000 1234')", [clinic]);
const service = await id(
  "insert into public.services (clinic_id, name_en, fee_paise) values ($1, 'Consultation', 50000)",
  [clinic],
);

const doctors = [];
for (const name of ["Dr Meera Iyer", "Dr Arjun Nair"]) {
  const doctor = await id("insert into public.doctors (clinic_id, display_name) values ($1, $2)", [clinic, name]);
  await db.query("insert into public.doctor_branches values ($1, $2, $3)", [clinic, doctor, branch]);
  await db.query("insert into public.doctor_services values ($1, $2, $3, null)", [clinic, doctor, service]);
  // Open every day, so booking can be tried from the desk and the chat.
  await db.query(
    `insert into public.schedules (clinic_id, doctor_id, branch_id, weekday, start_time, end_time, slot_min)
     select $1, $2, $3, d, '09:00', '20:00', 15 from generate_series(0, 6) d`,
    [clinic, doctor, branch],
  );
  doctors.push(doctor);
}

// [patient, doctor, minutes from now, status]. Times are kept inside today.
const day = [
  ["Priya Sharma", 0, -75, "completed"],
  ["Rohit Verma", 1, -60, "completed"],
  ["Ananya Reddy", 0, -45, "no_show"],
  ["Imran Qureshi", 0, -15, "with_doctor"],
  ["Lakshmi Menon", 1, -15, "with_doctor"],
  ["Suresh Gupta", 0, 0, "checked_in"],
  ["Kavya Nambiar", 1, 0, "checked_in"],
  ["Deepak Joshi", 0, 15, "checked_in"],
  ["Farida Shaikh", 1, -30, "booked"],
  ["Vikram Singh", 0, 30, "booked"],
  ["Neha Kulkarni", 1, 30, "booked"],
  ["Harpreet Kaur", 0, 45, "booked"],
  ["Sanjay Das", 1, 60, "booked"],
];
const quarter = 900_000;
const now = Math.floor(Date.now() / quarter) * quarter;
const midnight = Date.parse(`${new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}T00:00:00+05:30`);
// Near midnight the whole day is shifted so that all of it falls today.
const base = Math.min(Math.max(now, midnight + 75 * 60_000), midnight + 23 * 3_600_000 - 15 * 60_000);

let phone = 9800000000 + Math.floor(Math.random() * 100000) * 100;
// A few visits on the other days, so the week view has something to show.
const today = (midnight + 5.5 * 3_600_000) / 86_400_000;
const sinceMonday = (new Date(Math.round(today) * 86_400_000).getUTCDay() + 6) % 7;
const others = ["Meena Pillai", "Rahul Bose", "Sunita Rao", "Ajay Mishra", "Pooja Shetty", "Karan Malhotra"];
let next = 0;
for (let offset = -sinceMonday; offset < 6 - sinceMonday; offset++) {
  if (offset === 0) continue;
  for (const [hour, doctor] of [[9, 0], [11, 1], [15, 0]].slice(0, 2 + (Math.abs(offset) % 2))) {
    const minutes = (midnight + offset * 86_400_000 + hour * 3_600_000 - base) / 60_000;
    day.push([others[next++ % others.length], doctor, minutes, offset < 0 ? "completed" : "booked"]);
  }
}

for (const [name, doctor, minutes, status] of day) {
  const contact = await id("insert into public.contacts (clinic_id, phone) values ($1, $2)", [clinic, `+91${phone++}`]);
  const patient = await id("insert into public.patients (clinic_id, contact_id, name) values ($1, $2, $3)", [
    clinic,
    contact,
    name,
  ]);
  const start = new Date(base + minutes * 60_000);
  const end = new Date(start.getTime() + 15 * 60_000);
  await db.query(
    `insert into public.appointments (clinic_id, branch_id, doctor_id, service_id, patient_id,
       start_at, end_at, block_end_at, mode, seat, status, source, fee_paise, delay_min)
     values ($1, $2, $3, $4, $5, $6, $7, $7, 'slot', 1, $8, 'phone', 50000, $9)`,
    [clinic, branch, doctors[doctor], service, patient, start, end, status, doctor === 1 && status === "booked" && Math.abs(minutes) < 180 ? 20 : 0],
  );
}
await db.end();
console.log(`Demo clinic ready. Sign in as ${DEMO.email}; the password is in scripts/demo-data.mjs.`);
