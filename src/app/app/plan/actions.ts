"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { loadFamily } from "@/lib/parent/load";

/** 作り置きの「しっかり5品／軽く2品」を家族・週ごとに保存する（買い物リストにも使う） */
export async function setPlanMode(weekStart: string, mode: "full" | "light") {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || !["full", "light"].includes(mode)) return { ok: false };
  const ctx = await loadFamily();
  const supabase = await createClient();
  const { error } = await supabase.from("meal_plans").upsert({ family_id: ctx.family.id, week_start: weekStart, mode, updated_at: new Date().toISOString() });
  revalidatePath("/app/plan");
  revalidatePath("/app/shop");
  return { ok: !error };
}
