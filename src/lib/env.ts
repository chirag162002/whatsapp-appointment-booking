// NEXT_PUBLIC_ values must be read literally so Next.js can inline them.
function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const supabaseUrl = () =>
  required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
export const supabasePublishableKey = () =>
  required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
export const supabaseSecretKey = () =>
  required("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY);
export const appUrl = () => required("APP_URL", process.env.APP_URL);

/** Server-only settings, read when first needed so a build does not require them. */
export const serverEnv = (name: string) => required(name, process.env[name]);

/** "meta" sends real messages; anything else keeps them in the simulator. */
export const whatsappMode = () => (process.env.WHATSAPP_MODE === "meta" ? "meta" : "simulator");
