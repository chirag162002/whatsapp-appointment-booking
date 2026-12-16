// The chat: given what the patient sent and where they were, what to say next.
import * as Sentry from "@sentry/nextjs";
import { makeLink } from "@/features/payments/service";
import { signToken } from "@/lib/crypto";
import { formatRupees } from "@/lib/money";
import { appUrl, serverEnv } from "@/lib/env";
import type { Json } from "@/lib/db/types";
import type { Payload } from "@/lib/whatsapp/client";
import {
  appointmentOf, catalogue, dayLabel, freeDays, freeTimes, must, summary, upcoming, whenLabel,
  type Db,
} from "./data";
import { buttons, flow, list, t, text, type Key, type Language } from "./replies";

export type Input =
  | { kind: "text"; text: string }
  | { kind: "choice"; id: string }
  | { kind: "flow"; response: Record<string, unknown> }
  | { kind: "media" };

type Step =
  | "language" | "consent" | "menu" | "who" | "name" | "age" | "relation" | "guardian"
  | "flow" | "branch" | "doctor" | "service" | "date" | "time" | "confirm" | "appt" | "cancel";

type Draft = {
  purpose?: "book" | "family";
  patientId?: string;
  name?: string;
  isMinor?: boolean;
  relation?: string;
  branchId?: string;
  doctorId?: string;
  serviceId?: string;
  date?: string;
  start?: string;
  holdId?: string;
  /** The appointment being moved or cancelled. */
  appointmentId?: string;
  moving?: boolean;
  page?: number;
};

export type State = {
  agreed?: boolean;
  step?: Step;
  draft?: Draft;
  misses?: number;
  mediaWarned?: boolean;
};

export type Chat = {
  db: Db;
  clinic: { id: string; name: string; slug: string; status: string; pay_mode: string };
  flowId: string | null;
  contact: { id: string; language: Language; opted_out_at: string | null };
  conversation: { id: string; mode: "bot" | "human"; state: State; lastInboundAt: string | null };
  /** Meta's id of the message being answered, kept as consent evidence. */
  messageId: string;
};

export type Outcome = { state: Json; mode: "bot" | "human"; replies: Payload[] };

const WORDS: Record<string, string> = {
  stop: "stop", "बंद": "stop",
  start: "start",
  menu: "menu", "मेनू": "menu", hi: "menu", hello: "menu", "नमस्ते": "menu",
  human: "human", staff: "human", "मदद": "human",
  language: "language", "भाषा": "language",
};

/** Which choices make sense at which step. Menu and language work anywhere. */
const ACCEPTS: Record<string, Step[]> = {
  agree: ["consent"], decline: ["consent"],
  who: ["who"], age: ["age"], relation: ["relation"], guard: ["guardian"],
  br: ["branch"], doc: ["doctor"], svc: ["service"], date: ["date"], time: ["time"],
  ok: ["confirm"], change: ["confirm"],
  appt: ["appt"], resched: ["appt"], cancel: ["appt"], cancelyes: ["cancel"],
  more: ["who", "branch", "doctor", "service", "date", "time"],
};

export async function respond(chat: Chat, input: Input): Promise<Outcome> {
  const turn = new Turn(chat);
  await turn.run(input);
  return { state: turn.state as Json, mode: turn.mode, replies: turn.replies };
}

class Turn {
  state: State;
  mode: "bot" | "human";
  replies: Payload[] = [];
  private language: Language;
  private db: Db;
  private chat: Chat;

  constructor(chat: Chat) {
    this.chat = chat;
    this.db = chat.db;
    this.state = structuredClone(chat.conversation.state);
    this.mode = chat.conversation.mode;
    this.language = chat.contact.language;
  }

  private say(key: Key, vars?: Record<string, string | number>) {
    return t(this.language, key, vars);
  }

  private send(...payloads: Payload[]) {
    this.replies.push(...payloads);
  }

  private goto(step: Step, draft: Draft = this.state.draft ?? {}) {
    this.state = { ...this.state, step, draft };
  }

  private async phone() {
    const { data } = await this.db.rpc("public_clinic", { p_slug: this.chat.clinic.slug });
    return data?.[0]?.phone ?? "";
  }

  async run(input: Input) {
    const word = input.kind === "text" ? WORDS[input.text.trim().toLowerCase()] : undefined;
    // STOP and START work whatever else is happening.
    if (word === "stop") return this.stop();
    if (word === "start") return this.start();

    // Staff have the conversation until they hand it back, or a day of silence.
    const last = this.chat.conversation.lastInboundAt;
    if (this.mode === "human") {
      if (last && Date.now() - Date.parse(last) < 86_400_000) return;
      this.mode = "bot";
      this.state = { agreed: this.state.agreed };
    }

    if (input.kind === "media") {
      if (!this.state.mediaWarned) this.send(text(this.say("media.warning")));
      this.state.mediaWarned = true;
      return;
    }
    if (this.chat.clinic.status !== "active") {
      return this.send(text(this.say("unavailable", { phone: await this.phone() })));
    }
    if (input.kind === "choice" && input.id.startsWith("lang:")) return this.setLanguage(input.id.slice(5));
    // A template button: they were sent it because they had already agreed.
    if (input.kind === "choice" && input.id.startsWith("t:")) return this.templateButton(input.id);
    if (!this.state.agreed) return this.onboard(input);

    if (word === "menu") return this.menu();
    if (word === "human") return this.human();
    if (word === "language") return this.askLanguage();

    if (input.kind === "flow") return this.flowDone(input.response);
    if (input.kind === "choice") return this.choose(input.id);
    return this.typed(input.text.trim());
  }

  // First contact -------------------------------------------------------------

  private askLanguage() {
    this.state.step = "language";
    this.send(
      buttons(this.say("language.ask"), [
        { id: "lang:en", title: "English" },
        { id: "lang:hi", title: "हिन्दी" },
      ]),
    );
  }

  private async setLanguage(value: string) {
    this.language = value === "hi" ? "hi" : "en";
    must(await this.db.from("contacts").update({ language: this.language }).eq("id", this.chat.contact.id));
    if (this.state.agreed) return this.menu();
    this.askConsent();
  }

  private askConsent() {
    this.state.step = "consent";
    const link = `${appUrl()}/c/${this.chat.clinic.slug}/privacy?lang=${this.language}`;
    this.send(
      buttons(this.say("consent.ask", { clinic: this.chat.clinic.name, link }), [
        { id: "agree", title: this.say("consent.agree") },
        { id: "decline", title: this.say("consent.no") },
      ]),
    );
  }

  private async onboard(input: Input) {
    if (this.state.step !== "consent") return this.askLanguage();
    if (input.kind === "choice" && input.id === "agree") {
      await this.consent("utility", true);
      this.state.agreed = true;
      return this.menu();
    }
    if (input.kind === "choice" && input.id === "decline") {
      this.state = {};
      return this.send(text(this.say("consent.declined", { phone: await this.phone() })));
    }
    this.askConsent();
  }

  private async consent(purpose: "utility" | "marketing" | "guardian", granted: boolean, patientId?: string) {
    must(
      await this.db.from("consents").insert({
        clinic_id: this.chat.clinic.id,
        contact_id: this.chat.contact.id,
        patient_id: patientId ?? null,
        purpose,
        granted,
        source: "whatsapp",
        notice_version: "chat-v1",
        evidence: this.chat.messageId,
      }),
    );
  }

  private async stop() {
    this.mode = "bot";
    this.state = { agreed: this.state.agreed };
    if (this.chat.contact.opted_out_at) return;
    must(
      await this.db.from("contacts").update({ opted_out_at: new Date().toISOString() }).eq("id", this.chat.contact.id),
    );
    await this.consent("utility", false);
    await this.consent("marketing", false);
    must(
      await this.db
        .from("messages")
        .update({ status: "cancelled" })
        .eq("conversation_id", this.chat.conversation.id)
        .eq("status", "queued")
        .eq("business_initiated", true),
    );
    this.send(text(this.say("stop.done")));
  }

  private async start() {
    must(await this.db.from("contacts").update({ opted_out_at: null }).eq("id", this.chat.contact.id));
    await this.consent("utility", true);
    this.send(text(this.say("start.done")));
  }

  private async templateButton(id: string) {
    const [, action, appointmentId = ""] = id.split(":");
    this.state = { agreed: true, step: "menu" };
    if (action === "book" || action === "again") return this.begin("book");
    if (!appointmentId) return this.mine();
    if (action === "resched") return this.reschedule(appointmentId);
    if (action === "cancel") return this.askCancel(appointmentId);
    const a = await appointmentOf(this.db, this.chat.contact.id, appointmentId);
    if (a?.status !== "booked") return this.mine();
    must(await this.db.from("appointments").update({ confirmed_at: new Date().toISOString() }).eq("id", a.id));
    this.send(text(this.say("confirm.thanks")));
  }

  // Menu ------------------------------------------------------------------------

  private menu() {
    this.state = { agreed: true, step: "menu" };
    const rows = (["book", "mine", "info", "family", "human", "lang"] as const).map((id) => ({
      id: `menu:${id}`,
      title: this.say(`menu.${id}`),
    }));
    this.send(
      list(this.language, this.say("menu.body", { clinic: this.chat.clinic.name }), rows, 0, this.say("menu.button")),
    );
  }

  private async human() {
    this.mode = "human";
    this.state = { agreed: this.state.agreed };
    this.send(text(this.say("human.reply", { phone: await this.phone() })));
  }

  private async choose(id: string) {
    const at = id.indexOf(":");
    const kind = at < 0 ? id : id.slice(0, at);
    const value = at < 0 ? "" : id.slice(at + 1);

    if (kind === "menu") {
      if (value === "book") return this.begin("book");
      if (value === "mine") return this.mine();
      if (value === "info") return this.info();
      if (value === "family") return this.family();
      if (value === "human") return this.human();
      if (value === "lang") return this.askLanguage();
      return this.menu();
    }
    if (kind === "addfamily") return this.begin("family");
    // An old button from earlier in the chat must not act on today's state.
    if (!this.state.step || !ACCEPTS[kind]?.includes(this.state.step)) {
      this.send(text(this.say("expired")));
      return this.menu();
    }
    this.state.misses = 0;
    const draft = this.state.draft ?? {};

    switch (kind) {
      case "who":
        if (value === "new") return this.askName(draft);
        return this.next({ ...draft, patientId: value });
      case "age":
        return this.askRelation({ ...draft, isMinor: value === "child" });
      case "relation":
        return this.askGuardianOrSave({ ...draft, relation: value });
      case "guard":
        if (value === "yes") return this.savePatient(draft, true);
        this.send(text(this.say("guardian.declined")));
        return this.menu();
      case "br":
        return this.next({ ...draft, branchId: value, page: 0 });
      case "doc":
        return this.next({ ...draft, doctorId: value, page: 0 });
      case "svc":
        return this.next({ ...draft, serviceId: value, page: 0 });
      case "date":
        return this.next({ ...draft, date: value, page: 0 });
      case "time":
        return this.pickTime({ ...draft, start: value });
      case "more":
        return this.next({ ...draft, page: Number(value) || 0 });
      case "ok":
        return this.confirm(draft);
      case "change":
        await this.release(draft);
        return this.next({ ...draft, holdId: undefined, date: undefined, start: undefined, page: 0 });
      case "appt":
        return this.showAppointment(value);
      case "resched":
        return this.reschedule(value);
      case "cancel":
        return this.askCancel(value);
      case "cancelyes":
        return this.cancel(value);
    }
  }

  private async typed(value: string) {
    if (this.state.step === "name") {
      if (value.length < 1 || value.length > 80) return this.send(text(this.say("name.ask")));
      return this.askAge({ ...this.state.draft, name: value });
    }
    // Typing instead of opening the form means the form is not working for them.
    if (this.state.step === "flow") return this.pickInChat(this.state.draft ?? {});
    this.state.misses = (this.state.misses ?? 0) + 1;
    if (this.state.misses < 2) {
      const misses = this.state.misses;
      this.menu();
      this.state.misses = misses;
      return;
    }
    this.send(
      buttons(this.say("menu.body", { clinic: this.chat.clinic.name }), [
        { id: "menu:human", title: this.say("button.human") },
        { id: "menu:main", title: this.say("button.menu") },
      ]),
    );
  }

  // Booking ---------------------------------------------------------------------

  private async members() {
    return must(
      await this.db
        .from("patients")
        .select("id, name")
        .eq("contact_id", this.chat.contact.id)
        .is("merged_into", null)
        .order("name"),
    );
  }

  private async begin(purpose: "book" | "family") {
    const draft: Draft = { purpose };
    if (purpose === "family") return this.askName(draft);
    return this.next(draft);
  }

  private askName(draft: Draft) {
    this.goto("name", draft);
    this.send(text(this.say("name.ask")));
  }

  private askAge(draft: Draft) {
    this.goto("age", draft);
    this.send(
      buttons(this.say("age.ask", { name: draft.name! }), [
        { id: "age:adult", title: this.say("age.adult") },
        { id: "age:child", title: this.say("age.child") },
      ]),
    );
  }

  private askRelation(draft: Draft) {
    this.goto("relation", draft);
    const relations = draft.isMinor
      ? (["self", "child", "other"] as const)
      : (["self", "spouse", "child", "parent", "other"] as const);
    this.send(
      list(
        this.language,
        this.say("relation.ask", { name: draft.name! }),
        relations.map((r) => ({ id: `relation:${r}`, title: this.say(`relation.${r}`) })),
      ),
    );
  }

  private async askGuardianOrSave(draft: Draft) {
    // A child writing about themselves is not a guardian.
    if (draft.isMinor && draft.relation === "self") {
      this.send(text(this.say("guardian.declined")));
      return this.menu();
    }
    if (!draft.isMinor) return this.savePatient(draft, false);
    this.goto("guardian", draft);
    this.send(
      buttons(this.say("guardian.ask", { name: draft.name! }), [
        { id: "guard:yes", title: this.say("yes") },
        { id: "guard:no", title: this.say("no") },
      ]),
    );
  }

  private async savePatient(draft: Draft, guardian: boolean) {
    const saved = must(
      await this.db
        .from("patients")
        .insert({
          clinic_id: this.chat.clinic.id,
          contact_id: this.chat.contact.id,
          name: draft.name!,
          relation: draft.relation ?? "self",
          is_minor: draft.isMinor ?? false,
        })
        .select("id")
        .single(),
    );
    if (guardian) await this.consent("guardian", true, saved.id);
    if (draft.purpose === "family") {
      this.send(text(this.say("family.added", { name: draft.name! })));
      return this.menu();
    }
    return this.next({ ...draft, patientId: saved.id });
  }

  /** Asks for the first thing still missing, filling in anything with one choice. */
  private async next(draft: Draft): Promise<void> {
    if (!draft.patientId) {
      const members = await this.members();
      if (!members.length) return this.askName(draft);
      this.goto("who", draft);
      const rows = members.map((m) => ({ id: `who:${m.id}`, title: m.name }));
      rows.push({ id: "who:new", title: this.say("who.new") });
      return this.send(list(this.language, this.say("who.ask"), rows, draft.page));
    }
    if (this.chat.flowId && !draft.moving && !draft.branchId) return this.openFlow(draft);
    return this.pickInChat(draft);
  }

  private async openFlow(draft: Draft) {
    const patient = must(
      await this.db.from("patients").select("name").eq("id", draft.patientId!).eq("contact_id", this.chat.contact.id).single(),
    );
    this.goto("flow", draft);
    const token = signToken(
      serverEnv("FLOW_TOKEN_SECRET"),
      { c: this.chat.conversation.id, p: draft.patientId },
      3600,
    );
    this.send(flow(this.say("flow.body", { name: patient.name }), this.say("flow.button"), this.chat.flowId!, token));
  }

  private async pickInChat(draft: Draft): Promise<void> {
    const options = await catalogue(this.db, this.chat.clinic.id);
    const page = draft.page ?? 0;
    const ask = (step: Step, key: Key, rows: { id: string; title: string; description?: string }[], vars?: Record<string, string>) => {
      this.goto(step, draft);
      this.send(list(this.language, this.say(key, vars), rows, page));
    };

    if (!draft.branchId) {
      if (!options.branches.length) return this.noSlots();
      if (options.branches.length > 1) {
        return ask("branch", "branch.ask", options.branches.map((b) => ({ id: `br:${b.id}`, title: b.name, description: b.address })));
      }
      draft = { ...draft, branchId: options.branches[0]!.id };
    }
    if (!draft.doctorId) {
      const doctors = options.doctorsAt(draft.branchId!);
      if (!doctors.length) return this.noSlots();
      if (doctors.length > 1) {
        return ask("doctor", "doctor.ask", doctors.map((d) => ({ id: `doc:${d.id}`, title: d.display_name, description: d.speciality })));
      }
      draft = { ...draft, doctorId: doctors[0]!.id };
    }
    if (!draft.serviceId) {
      const services = options.servicesOf(draft.doctorId!, this.language);
      if (!services.length) return this.noSlots();
      if (services.length > 1) {
        return ask("service", "service.ask", services.map((s) => ({ id: `svc:${s.id}`, title: s.name, description: s.fee })));
      }
      draft = { ...draft, serviceId: services[0]!.id };
    }
    if (!draft.date) {
      const days = await freeDays(this.db, draft.doctorId!, draft.branchId!, this.language);
      if (!days.length) return this.noSlots();
      return ask("date", "date.ask", days.map((d) => ({ id: `date:${d}`, title: dayLabel(d, this.language) })));
    }
    const times = await freeTimes(this.db, draft.doctorId!, draft.branchId!, draft.date, this.language);
    if (!times.length) return this.next({ ...draft, date: undefined, page: 0 });
    return ask(
      "time",
      "time.ask",
      times.map((s) => ({ id: `time:${s.start}`, title: s.title, description: s.description })),
      { date: dayLabel(draft.date, this.language) },
    );
  }

  private noSlots() {
    this.state.step = "menu";
    this.send(
      buttons(this.say("slots.none"), [
        { id: "menu:human", title: this.say("button.human") },
        { id: "menu:main", title: this.say("button.menu") },
      ]),
    );
  }

  private confirmButtons(details: string) {
    this.send(
      buttons(this.say("confirm.ask", { summary: details }), [
        { id: "ok", title: this.say("confirm.ok") },
        { id: "change", title: this.say("confirm.change") },
      ]),
    );
  }

  private async release(draft: Draft) {
    if (!draft.holdId) return;
    const released = await this.db.rpc("cancel_by_patient", {
      p_appointment: draft.holdId,
      p_contact: this.chat.contact.id,
    });
    // Already expired or gone is as good as released.
    if (released.error && released.error.message !== "BAD_STATUS_CHANGE") {
      throw new Error(released.error.message);
    }
  }

  private async pickTime(draft: Draft): Promise<void> {
    if (draft.moving) {
      // Nothing is held: the old place stays theirs until the move succeeds.
      const current = await appointmentOf(this.db, this.chat.contact.id, draft.appointmentId!);
      if (!current) return this.menu();
      this.goto("confirm", draft);
      return this.confirmButtons(
        [current.patients.name, whenLabel(draft.start!, this.language), current.doctors.display_name].join("\n"),
      );
    }
    const held = await this.db.rpc("create_booking", {
      p_doctor: draft.doctorId!,
      p_branch: draft.branchId!,
      p_service: draft.serviceId!,
      p_patient: draft.patientId!,
      p_start: draft.start!,
      p_source: "whatsapp",
      p_hold: true,
    });
    if (held.error) return this.taken(draft, held.error.message);
    const appointment = await appointmentOf(this.db, this.chat.contact.id, held.data);
    this.goto("confirm", { ...draft, holdId: held.data });
    this.confirmButtons(summary(appointment!, this.language));
  }

  private async taken(draft: Draft, error: string) {
    if (!["SLOT_TAKEN", "SESSION_FULL", "NOT_A_SLOT", "HOLD_EXPIRED", "SAME_TIME"].includes(error)) {
      throw new Error(error);
    }
    this.send(text(this.say("slots.taken")));
    return this.next({ ...draft, holdId: undefined, start: undefined, page: 0 });
  }

  private async confirm(draft: Draft) {
    if (draft.moving) {
      const moved = await this.db.rpc("reschedule_appointment", {
        p_id: draft.appointmentId!,
        p_doctor: draft.doctorId!,
        p_branch: draft.branchId!,
        p_start: draft.start!,
      });
      if (moved.error?.message === "BAD_STATUS_CHANGE") return this.menu();
      if (moved.error) return this.taken(draft, moved.error.message);
      return this.booked(moved.data, "booking.moved");
    }
    if (await this.mustPayFirst(draft.holdId!)) return this.payFirst(draft);
    const confirmed = await this.db.rpc("confirm_appointment", { p_id: draft.holdId! });
    if (confirmed.error) {
      // Already confirmed means this message is being handled a second time.
      const current = await appointmentOf(this.db, this.chat.contact.id, draft.holdId!);
      if (current?.status !== "booked") return this.taken(draft, confirmed.error.message);
    }
    return this.booked(draft.holdId!, "booking.done");
  }

  private async booked(id: string, key: "booking.done" | "booking.moved") {
    const appointment = await appointmentOf(this.db, this.chat.contact.id, id);
    this.state = { agreed: true, step: "menu" };
    if (appointment) this.send(text(this.say(key, { summary: summary(appointment, this.language) })));
    if (appointment && key === "booking.done" && this.chat.clinic.pay_mode === "optional") {
      await this.offerPayment(appointment.id);
    }
  }

  // Paying online ----------------------------------------------------------------

  private async canCharge(id: string) {
    const [account, appointment] = await Promise.all([
      this.db.from("razorpay_accounts").select("clinic_id").eq("clinic_id", this.chat.clinic.id).maybeSingle().then(must),
      appointmentOf(this.db, this.chat.contact.id, id),
    ]);
    // Razorpay's smallest charge is one rupee.
    return account && appointment && appointment.fee_paise >= 100 ? appointment : null;
  }

  private async mustPayFirst(id: string) {
    if (this.chat.clinic.pay_mode !== "required") return false;
    return (await this.canCharge(id))?.status === "held";
  }

  private async link(id: string) {
    const started = await this.db.rpc("start_payment", { p_appointment: id, p_contact: this.chat.contact.id });
    if (started.error) return { error: started.error.message };
    const payment = started.data;
    try {
      return { url: payment.link_url ?? (await makeLink(this.db, payment)), amount: formatRupees(payment.amount_paise) };
    } catch (error) {
      Sentry.captureException(error);
      must(await this.db.from("payments").update({ status: "failed" }).eq("id", payment.id));
      return { error: "UPSTREAM" };
    }
  }

  /** The place stays held, unconfirmed, until the money arrives. */
  private async payFirst(draft: Draft): Promise<void> {
    const made = await this.link(draft.holdId!);
    if (made.error === "HOLD_EXPIRED") return this.taken(draft, made.error);
    if (!made.url) {
      this.send(text(this.say("pay.problem")));
      this.goto("confirm", draft);
      return this.confirmButtons(this.say("pay.retry"));
    }
    this.state = { agreed: true, step: "menu" };
    this.send(text(this.say("pay.required", { amount: made.amount!, link: made.url })));
  }

  private async offerPayment(id: string) {
    if (!(await this.canCharge(id))) return;
    const made = await this.link(id);
    if (made.url) this.send(text(this.say("pay.optional", { amount: made.amount!, link: made.url })));
  }

  private async flowDone(response: Record<string, unknown>) {
    const id = String(response.appointment_id ?? "");
    const appointment = /^[0-9a-f-]{36}$/.test(id) ? await appointmentOf(this.db, this.chat.contact.id, id) : null;
    if (appointment?.status === "held" && (await this.mustPayFirst(id))) return this.payFirst({ holdId: id });
    if (appointment?.status !== "booked") return this.menu();
    return this.booked(id, "booking.done");
  }

  // Existing appointments ---------------------------------------------------------

  private async mine() {
    const appointments = await upcoming(this.db, this.chat.contact.id);
    if (!appointments.length) {
      this.send(text(this.say("mine.none")));
      return this.menu();
    }
    this.goto("appt", {});
    this.send(
      list(
        this.language,
        this.say("mine.ask"),
        appointments.map((a) => ({
          id: `appt:${a.id}`,
          title: whenLabel(a.start_at, this.language),
          description: `${a.patients.name} · ${a.doctors.display_name}`,
        })),
      ),
    );
  }

  private async showAppointment(id: string) {
    const a = await appointmentOf(this.db, this.chat.contact.id, id);
    if (a?.status !== "booked") return this.mine();
    this.goto("appt", {});
    this.send(
      buttons(this.say("appt.ask", { summary: summary(a, this.language) }), [
        { id: `resched:${a.id}`, title: this.say("appt.reschedule") },
        { id: `cancel:${a.id}`, title: this.say("appt.cancel") },
        { id: "menu:main", title: this.say("button.menu") },
      ]),
    );
  }

  /** The appointment, if the patient may still change it themselves. */
  private async changeable(id: string) {
    const a = await appointmentOf(this.db, this.chat.contact.id, id);
    if (a?.status !== "booked") {
      await this.mine();
      return null;
    }
    const clinic = must(await this.db.from("clinics").select("cancel_cutoff_min").eq("id", this.chat.clinic.id).single());
    if (Date.parse(a.start_at) - clinic.cancel_cutoff_min * 60_000 >= Date.now()) return a;
    await this.tooLate();
    return null;
  }

  private async tooLate() {
    this.state.step = "menu";
    this.send(
      buttons(this.say("change.late", { phone: await this.phone() }), [
        { id: "menu:human", title: this.say("button.human") },
        { id: "menu:main", title: this.say("button.menu") },
      ]),
    );
  }

  private async reschedule(id: string) {
    const a = await this.changeable(id);
    if (!a) return;
    return this.pickInChat({
      moving: true,
      appointmentId: a.id,
      patientId: a.patient_id,
      doctorId: a.doctor_id,
      branchId: a.branch_id,
      serviceId: a.service_id,
    });
  }

  private async askCancel(id: string) {
    const a = await this.changeable(id);
    if (!a) return;
    this.goto("cancel", { appointmentId: a.id });
    this.send(
      buttons(this.say("cancel.ask", { summary: summary(a, this.language) }), [
        { id: `cancelyes:${a.id}`, title: this.say("yes") },
        { id: "menu:main", title: this.say("no") },
      ]),
    );
  }

  private async cancel(id: string) {
    const result = await this.db.rpc("cancel_by_patient", { p_appointment: id, p_contact: this.chat.contact.id });
    if (result.error?.message === "TOO_LATE") return this.tooLate();
    if (result.error && !["NOT_FOUND", "BAD_STATUS_CHANGE"].includes(result.error.message)) {
      throw new Error(result.error.message);
    }
    this.state = { agreed: true, step: "menu" };
    if (!result.error) this.send(text(this.say("cancel.done")));
    else this.menu();
  }

  // Information -------------------------------------------------------------------

  private async info() {
    const options = await catalogue(this.db, this.chat.clinic.id);
    const places = options.allBranches.map((b) => [b.name, b.address, b.phone, b.map_url].filter(Boolean).join("\n"));
    const fees = new Set(
      options.branches.flatMap((b) =>
        options.doctorsAt(b.id).flatMap((d) =>
          options.servicesOf(d.id, this.language).map((s) => `${d.display_name}, ${s.name}: ${s.fee}`),
        ),
      ),
    );
    this.send(text([this.chat.clinic.name, ...places, `${this.say("info.fees")}:\n${[...fees].join("\n")}`].join("\n\n")));
    this.state.step = "menu";
  }

  private async family() {
    const members = await this.members();
    const body = members.length
      ? this.say("family.list", { names: members.map((m) => m.name).join("\n") })
      : this.say("family.none");
    this.state.step = "menu";
    this.send(
      buttons(body, [
        { id: "addfamily", title: this.say("family.add") },
        { id: "menu:main", title: this.say("button.menu") },
      ]),
    );
  }
}
