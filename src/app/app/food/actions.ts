"use server";
import { childIds } from "@/components/parent/home/child-ids";
import { foodGroups } from "@/components/parent/home/helpers";
import { todayJST } from "@/lib/dates";
import { logEvent } from "@/lib/events";

const REACTIONS = ["問題なし", "口のまわりが少し赤い", "食べなかった"];
type Res = { ok: true; date?: string } | { ok: false; error: string };

async function message(ids: NonNullable<Awaited<ReturnType<typeof childIds>>>, body: string) {
  return ids.supabase.from("parent_messages").insert({ facility_id: ids.facilityId, family_id: ids.familyId, child_id: ids.childId, kind: "food", body, created_by: ids.userId });
}
const ev = (ids: NonNullable<Awaited<ReturnType<typeof childIds>>>, food: string, reaction: string) =>
  logEvent("food_check", "parent", { family: ids.familyId, child: ids.childId, food, reaction }, { family_id: ids.familyId, facility_id: ids.facilityId });

/** 食材を選ぶ（今日の日付で「試した食材」に入れ、園に知らせる）／選ぶのをやめる（記録は残す） */
export async function pickFood(childId: string, key: string, on: boolean): Promise<Res> {
  const ids = await childIds(childId);
  if (!ids) return { ok: false, error: "保存できませんでした" };
  const item = foodGroups({ allergies: ids.allergies }).flatMap((g) => g.items).find((x) => x.id === key);
  if (!item || item.na) return { ok: false, error: "この食材は選べません" };
  if (!on) {
    const { error } = await ids.supabase.from("food_checks").update({ picked: false, updated_at: new Date().toISOString() }).eq("child_id", childId).eq("food_key", key);
    return error ? { ok: false, error: "保存できませんでした" } : { ok: true };
  }
  const date = todayJST();
  const { error } = await ids.supabase.from("food_checks").upsert({ child_id: childId, food_key: key, label: item.label, tried_on: date, reaction: "問題なし", picked: true, updated_at: new Date().toISOString() }, { onConflict: "child_id,food_key" });
  if (error) return { ok: false, error: "保存できませんでした" };
  await message(ids, `おうちで「${item.label}」を試しました：問題なし`);
  await ev(ids, item.label, "問題なし");
  return { ok: true, date };
}

/** 試した食材の反応を変える（園にも知らせる） */
export async function setReaction(childId: string, key: string, reaction: string): Promise<Res> {
  const ids = await childIds(childId);
  if (!ids || !REACTIONS.includes(reaction)) return { ok: false, error: "保存できませんでした" };
  const { data, error } = await ids.supabase.from("food_checks").update({ reaction, updated_at: new Date().toISOString() }).eq("child_id", childId).eq("food_key", key).select("label").single();
  if (error || !data) return { ok: false, error: "保存できませんでした" };
  await message(ids, `おうちで「${data.label}」：${reaction}`);
  await ev(ids, data.label, reaction);
  return { ok: true };
}

/** メモを保存する */
export async function setMemo(childId: string, key: string, memo: string): Promise<Res> {
  const ids = await childIds(childId);
  if (!ids) return { ok: false, error: "保存できませんでした" };
  const { error } = await ids.supabase.from("food_checks").update({ memo: memo.slice(0, 300), updated_at: new Date().toISOString() }).eq("child_id", childId).eq("food_key", key);
  return error ? { ok: false, error: "メモを保存できませんでした" } : { ok: true };
}

/** 「更新して園に送る」：選んだ食材の一覧をまとめて園に送る */
export async function sendFoodList(childId: string, stage: string): Promise<Res> {
  const ids = await childIds(childId);
  if (!ids) return { ok: false, error: "送れませんでした" };
  const { data } = await ids.supabase.from("food_checks").select("label").eq("child_id", childId).eq("picked", true).order("tried_on");
  const total = foodGroups({ allergies: ids.allergies }).flatMap((g) => g.items).filter((x) => !x.na).length;
  const labels = (data ?? []).map((x) => x.label);
  const { error } = await message(ids, `おうちで食べた食材（${stage}・${labels.length}/${total}）：${labels.join("、") || "なし"}`);
  return error ? { ok: false, error: "送れませんでした" } : { ok: true };
}
