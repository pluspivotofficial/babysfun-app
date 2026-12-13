"use server";
import CONTENT from "@/lib/content";
import { createClient } from "@/lib/supabase/server";

/** 苦手な食材の登録・解除（child_dislikes）。RLS で自分の家族の子だけ */
export async function toggleDislike(childId: string, food: string, on: boolean) {
  if (!(CONTENT.DISLIKE_OPTS as string[]).includes(food)) return { ok: false as const };
  const supabase = await createClient();
  const { error } = on
    ? await supabase.from("child_dislikes").upsert({ child_id: childId, food }, { onConflict: "child_id,food", ignoreDuplicates: true })
    : await supabase.from("child_dislikes").delete().eq("child_id", childId).eq("food", food);
  return { ok: !error } as { ok: boolean };
}
