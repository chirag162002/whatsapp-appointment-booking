import { beforeAll, describe, expect, it } from "vitest";
import {
  addStaff,
  admin,
  anon,
  createClinic,
  createPlatformAdmin,
  createUser,
  sql,
} from "./helpers";

// Every public table must be listed here and covered by the tests below.
const TABLES = [
  "appointment_events",
  "appointments",
  "audit_log",
  "branches",
  "broadcasts",
  "clinics",
  "consents",
  "contacts",
  "conversations",
  "data_requests",
  "doctor_branches",
  "doctor_services",
  "doctors",
  "follow_ups",
  "invoices",
  "memberships",
  "messages",
  "notices",
  "patients",
  "payments",
  "plans",
  "platform_admins",
  "profiles",
  "queue_sessions",
  "razorpay_accounts",
  "razorpay_secrets",
  "refunds",
  "schedules",
  "services",
  "subscriptions",
  "templates",
  "time_off",
  "webhook_events",
  "whatsapp_accounts",
  "whatsapp_secrets",
] as const;

// Owners edit setup tables directly (RLS decides); everything else is read-only.
const OWNER_EDITS = [
  "branches",
  "doctor_branches",
  "doctor_services",
  "doctors",
  "schedules",
  "services",
  "time_off",
];

type Staff = Awaited<ReturnType<typeof addStaff>>;
let platform: Awaited<ReturnType<typeof createPlatformAdmin>>;
let clinicA: string;
let clinicB: string;
let ownerA: Staff;
let receptionistA: Staff;
let ownerB: Staff;

beforeAll(async () => {
  platform = await createPlatformAdmin();
  clinicA = await createClinic(platform);
  clinicB = await createClinic(platform);
  ownerA = await addStaff(platform.id, clinicA, "owner");
  receptionistA = await addStaff(ownerA.id, clinicA, "receptionist");
  ownerB = await addStaff(platform.id, clinicB, "owner");
});

describe("schema", () => {
  it("covers every public table, all with RLS on", async () => {
    const rows = await sql<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind in ('r','p') order by relname`,
    );
    expect(rows.map((r) => r.relname)).toEqual([...TABLES]);
    expect(rows.filter((r) => !r.relrowsecurity)).toEqual([]);
  });

  it("lets signed-in users write only the setup tables", async () => {
    const rows = await sql<{ table_name: string; grantee: string; privilege_type: string }>(
      `select table_name, grantee, privilege_type from information_schema.role_table_grants
       where table_schema = 'public' and grantee in ('anon','authenticated')
         and not (grantee = 'authenticated' and privilege_type = 'SELECT')`,
    );
    expect(rows.filter((r) => r.grantee === "anon")).toEqual([]);
    expect(new Set(rows.map((r) => r.table_name))).toEqual(new Set(OWNER_EDITS));
  });
});
describe("tenant isolation", () => {
  it.each(TABLES)("gives anonymous visitors nothing from %s", async (table) => {
    const { data, error } = await anon().from(table).select("*");
    expect(error).not.toBeNull();
    expect(data).toBeNull();
  });

  it("shows an owner only their own clinic", async () => {
    const clinics = await ownerA.client.from("clinics").select("id");
    expect(clinics.data).toEqual([{ id: clinicA }]);

    const members = await ownerA.client.from("memberships").select("clinic_id");
    expect(new Set(members.data?.map((m) => m.clinic_id))).toEqual(new Set([clinicA]));

    const profiles = await ownerA.client.from("profiles").select("id");
    const ids = profiles.data?.map((p) => p.id);
    expect(ids).toContain(receptionistA.id);
    expect(ids).not.toContain(ownerB.id);

    const audit = await ownerA.client.from("audit_log").select("clinic_id");
    expect(audit.data?.length).toBeGreaterThan(0);
    expect(audit.data?.every((row) => row.clinic_id === clinicA)).toBe(true);

    const admins = await ownerA.client.from("platform_admins").select("user_id");
    expect(admins.data).toEqual([]);
  });

  it("shows a receptionist only themselves and their clinic", async () => {
    const members = await receptionistA.client.from("memberships").select("user_id");
    expect(members.data).toEqual([{ user_id: receptionistA.id }]);
    const audit = await receptionistA.client.from("audit_log").select("id");
    expect(audit.data).toEqual([]);
    const profiles = await receptionistA.client.from("profiles").select("id");
    expect(profiles.data).toEqual([{ id: receptionistA.id }]);
  });

  it("does not let an owner change another clinic", async () => {
    const insert = await ownerA.client
      .from("memberships")
      .insert({ clinic_id: clinicB, user_id: ownerA.id, role: "owner" });
    const update = await ownerA.client.from("clinics").update({ name: "x" }).eq("id", clinicB);
    const remove = await ownerA.client.from("memberships").delete().eq("clinic_id", clinicB);
    for (const result of [insert, update, remove]) expect(result.error?.code).toBe("42501");

    const rpc = await ownerA.client.rpc("update_membership", {
      p_membership: ownerB.membershipId,
      p_role: "doctor",
      p_can_refund: true,
      p_can_export: true,
      p_active: false,
    });
    expect(rpc.error?.message).toBe("FORBIDDEN");
  });

  it("keeps platform functions away from clinic staff", async () => {
    const create = await ownerA.client.rpc("create_clinic", { p_name: "Sneaky", p_slug: "sneaky" });
    const suspend = await ownerA.client.rpc("set_clinic_status", {
      p_clinic: clinicB,
      p_status: "suspended",
    });
    expect(create.error?.message).toBe("FORBIDDEN");
    expect(suspend.error?.message).toBe("FORBIDDEN");
  });

  it("keeps server-only functions away from signed-in users", async () => {
    const add = await ownerA.client.rpc("add_membership", {
      p_actor: platform.id,
      p_clinic: clinicB,
      p_user: ownerA.id,
      p_role: "owner",
    });
    const link = await ownerA.client.rpc("authorize_password_link", {
      p_actor: platform.id,
      p_clinic: clinicB,
      p_user: ownerB.id,
    });
    expect(add.error?.code).toBe("42501");
    expect(link.error?.code).toBe("42501");
  });

  it("shows platform admins only clinic-level events", async () => {
    const audit = await platform.client.from("audit_log").select("action");
    expect(audit.data?.every((row) => row.action.startsWith("clinic."))).toBe(true);
  });
});

describe("staff rules", () => {
  const update = (client: Staff["client"], membershipId: string, active: boolean) =>
    client.rpc("update_membership", {
      p_membership: membershipId,
      p_role: "owner",
      p_can_refund: false,
      p_can_export: false,
      p_active: active,
    });

  it("never removes the last owner", async () => {
    const result = await update(ownerA.client, ownerA.membershipId, false);
    expect(result.error?.message).toBe("LAST_OWNER");
  });

  it("refuses a receptionist managing staff", async () => {
    const result = await update(receptionistA.client, ownerA.membershipId, true);
    expect(result.error?.message).toBe("FORBIDDEN");
  });

  it("cuts off a deactivated member at once", async () => {
    const extra = await addStaff(ownerA.id, clinicA, "doctor");
    await update(ownerA.client, extra.membershipId, false);
    const clinics = await extra.client.from("clinics").select("id");
    expect(clinics.data).toEqual([]);
  });

  it("makes a suspended clinic read-only for its owner", async () => {
    const clinic = await createClinic(platform);
    const owner = await addStaff(platform.id, clinic, "owner");
    await platform.client.rpc("set_clinic_status", { p_clinic: clinic, p_status: "suspended" });

    expect((await update(owner.client, owner.membershipId, true)).error?.message).toBe(
      "CLINIC_SUSPENDED",
    );
    expect((await owner.client.from("clinics").select("id")).data).toEqual([{ id: clinic }]);
  });
});

describe("password links", () => {
  const authorize = (actor: string, clinic: string, user: string) =>
    admin.rpc("authorize_password_link", { p_actor: actor, p_clinic: clinic, p_user: user });

  it("allows an owner to reset their own staff", async () => {
    expect((await authorize(ownerA.id, clinicA, receptionistA.id)).data).toBe(true);
  });

  it("refuses platform admins, outsiders and shared accounts", async () => {
    expect((await authorize(ownerA.id, clinicA, platform.id)).data).toBe(false);
    expect((await authorize(ownerA.id, clinicA, ownerB.id)).data).toBe(false);

    const shared = await addStaff(ownerA.id, clinicA, "doctor");
    await admin.rpc("add_membership", {
      p_actor: ownerB.id,
      p_clinic: clinicB,
      p_user: shared.id,
      p_role: "doctor",
    });
    expect((await authorize(ownerA.id, clinicA, shared.id)).data).toBe(false);
  });

  it("refuses to attach a never-used account invited by another clinic", async () => {
    const email = `pending-${crypto.randomUUID()}@example.test`;
    const invited = await admin.auth.admin.generateLink({ type: "invite", email });
    const userId = invited.data.user!.id;
    const add = (actor: string, clinic: string) =>
      admin.rpc("add_membership", {
        p_actor: actor,
        p_clinic: clinic,
        p_user: userId,
        p_role: "doctor",
      });

    expect((await add(ownerA.id, clinicA)).error).toBeNull();
    expect((await add(ownerB.id, clinicB)).error?.message).toBe("PENDING_ELSEWHERE");
  });
});

describe("audit log", () => {
  it("cannot be edited or deleted, even by the database owner", async () => {
    await expect(sql("update public.audit_log set action = 'x'")).rejects.toThrow("append only");
    await expect(sql("delete from public.audit_log")).rejects.toThrow("append only");
  });

  it("records who did what", async () => {
    const { data } = await admin
      .from("audit_log")
      .select("actor_id, action")
      .eq("clinic_id", clinicA)
      .eq("action", "clinic.create");
    expect(data).toEqual([{ actor_id: platform.id, action: "clinic.create" }]);
    await createUser();
  });
});
