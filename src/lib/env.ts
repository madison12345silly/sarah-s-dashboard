export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
/** IANA time zone the clinic runs on; decides what "today" is. */
export const clinicTimeZone = process.env.CLINIC_TIMEZONE ?? "America/New_York";
