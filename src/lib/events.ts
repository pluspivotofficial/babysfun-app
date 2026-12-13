"use server";
import { createClient } from "@/lib/supabase/server";

/** 計測イベントを記録する（失敗しても画面は止めない） */
export async function logEvent(
  type: string,
  surface: "parent" | "staff" | "admin",
  params: Record<string, unknown> = {},
  ids: { facility_id?: string | null; family_id?: string | null; staff_id?: string | null } = {},
) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("events").insert({ type, surface, user_id: user.id, params, ...ids });
  } catch {
    /* 計測の失敗は無視 */
  }
}
