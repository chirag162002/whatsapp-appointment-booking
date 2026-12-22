# Before you sell this to a clinic

The software passes its tests with a simulator. **It has never run on the internet or sent a real WhatsApp message.** Do not promise a go-live date until steps 2 to 4 work.

## 1. Paperwork (start now)
- [ ] Have a lawyer review the [service agreement](legal/service-agreement.md), [data processing agreement](legal/data-processing-agreement.md), and the privacy and terms pages (English and Hindi).
- [ ] Fill in your business name, price and support hours.
- [ ] Clinic names a privacy contact (entered under Settings, Clinic).

## 2. Meta, in the clinic's name (can take weeks)
- [ ] Meta business portfolio and business verification
- [ ] A phone number not already used on WhatsApp
- [ ] Display name approval; profile with the clinic's phone and address
- [ ] Payment method in WhatsApp Manager (in INR)
- [ ] Appointment templates approved (submitted when the number is connected)

## 3. Hosting
- [ ] Supabase project in Mumbai on a paid plan. The free plan pauses quiet projects and has no automatic backups. Pro is listed at about $25 a month ([pricing](https://supabase.com/pricing)).
- [ ] Vercel Pro, about $20 a month ([pricing](https://vercel.com/pricing)). The free Hobby plan is only for "personal or non-commercial use" ([Vercel terms, section 4](https://vercel.com/legal/terms)), so it cannot be used for a paying clinic.
- [ ] A domain name
- [ ] Sentry project with email alerts, and an uptime monitor on `/api/health`
- [ ] Follow [DEPLOYMENT.md](DEPLOYMENT.md): turn off sign-ups, set the variables and the two Vault secrets (without them no reminders go out).

## 4. Prove it on the real setup
- [ ] Book, move, cancel and get a reminder from a real phone, in English and Hindi
- [ ] STOP and START
- [ ] Download and erase a made-up patient
- [ ] Restore a backup into a new project once
- [ ] Sign-in link from `npm run clinic:setup` works against the hosted database

## 5. Hand over
- [ ] Show the desk: Today, Walk-in, Add booking, the "Please phone" banner
- [ ] Tell them: no symptoms or reports in the app or chat; sign out on shared computers
- [ ] Agree who is called when something breaks, and the 6-hour incident reporting

## What it does not do
Online payments, several branches' staff logins, two-step sign-in, a chat inbox, reports, marketing messages. Do not sell these.

One login and one clinic per installation is what was tested. Give each clinic its own Supabase and Vercel project.
