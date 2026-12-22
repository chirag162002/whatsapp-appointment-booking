# Data processing agreement (draft for a lawyer)

Not reviewed by a lawyer. Part of the service agreement between [Provider] and [Clinic].

1. **Roles.** The Clinic is the Data Fiduciary; the Provider is its Data Processor under the Digital Personal Data Protection Act, 2023.
2. **Data.** Names, phone numbers or WhatsApp IDs, family relation, birth year, under-18 flag, appointments, consents and message records. No diagnosis, reports or prescriptions.
3. **Purpose.** Only to run the booking service, on the Clinic's instructions.
4. **Security.** Encryption in transit, encrypted WhatsApp token, access control, logs, backups, and the controls in the security document.
5. **Sub-processors.** Meta (WhatsApp), Supabase (database, Mumbai), Vercel (hosting, Mumbai), Sentry (error reports). Some process data outside India. The Provider gives notice before adding one.
6. **Breach.** The Provider tells the Clinic within [24] hours, sooner where CERT-In's 6-hour rule applies, and helps report it.
7. **Patient requests.** The service lets the Clinic export and erase data; the Provider helps on request.
8. **Retention.** Chats one year; webhook contents 30 days; other records until erased or the service ends.
9. **End.** Return the data if asked and delete it within 90 days; backups age out.
10. **Audit.** The Clinic may ask for evidence of these controls once a year.
