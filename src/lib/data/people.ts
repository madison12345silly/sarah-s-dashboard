import "server-only";
import { createClient } from "@/lib/supabase/server";

export async function jobTitles() {
  const supabase = await createClient();
  const { data } = await supabase.from("job_titles").select("id, name").order("sort");
  return data ?? [];
}

export async function nameDisplaySetting() {
  const supabase = await createClient();
  const { data } = await supabase.from("settings").select("client_name_display").single();
  return (data?.client_name_display ?? "first_last_initial") as "full" | "first_last_initial" | "initials";
}
