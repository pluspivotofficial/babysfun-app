"use server";
import { childIds } from "@/components/parent/home/child-ids";
import { logEvent } from "@/lib/events";

/** おうちでの様子を園に送る（parent_messages kind=note）。その子のその日は1回 */
export async function sendHomeNote(childId: string, date: string, text: string) {
  const ids = await childIds(childId);
  if (!ids || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false as const, error: "送れませんでした" };
  const { data: prev } = await ids.supabase.from("parent_messages").select("body").eq("child_id", childId).eq("kind", "note").eq("ref_date", date).limit(1);
  if (prev?.length) return { ok: true as const, body: prev[0].body as string };
  const body = text.trim().slice(0, 1000) || "（様子の記入なし・確認済み）";
  const { error } = await ids.supabase.from("parent_messages").insert({
    facility_id: ids.facilityId, family_id: ids.familyId, child_id: childId, kind: "note", body, created_by: ids.userId, ref_date: date,
  });
  if (error) return { ok: false as const, error: "送れませんでした。もう一度お試しください" };
  await logEvent("home_note", "parent", { family: ids.familyId, kind: "note", child: childId }, { family_id: ids.familyId, facility_id: ids.facilityId });
  return { ok: true as const, body };
}
