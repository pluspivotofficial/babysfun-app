"use server";
import { childIds } from "@/components/parent/home/child-ids";
import { todayJST } from "@/lib/dates";
import { logEvent } from "@/lib/events";
import { blockedBy, isZeroClass, summarize } from "@/lib/domain/foodcheck";
import { loadChecks, loadMaster } from "@/lib/parent/foodcheck";

const REACTIONS = ["問題なし", "口のまわりが少し赤い", "食べなかった"];
type Res = { ok: true; date?: string } | { ok: false; error: string };
type Ids = NonNullable<Awaited<ReturnType<typeof childIds>>>;

/** 自分の家族の0歳クラスの子で、園に食材マスタがあるか確かめる */
async function target(childId: string): Promise<(Ids & { master: string }) | null> {
  const ids = await childIds(childId);
  if (!ids) return null;
  const { data: c } = await ids.supabase.from("children").select("class_id").eq("id", childId).single();
  const [{ data: cls }, { data: fac }] = await Promise.all([
    c?.class_id ? ids.supabase.from("classes").select("age_label").eq("id", c.class_id).maybeSingle() : Promise.resolve({ data: null }),
    ids.supabase.from("facilities").select("food_master").eq("id", ids.facilityId).maybeSingle(),
  ]);
  if (!isZeroClass(cls?.age_label) || !fac?.food_master) return null;
  return { ...ids, master: fac.food_master as string };
}

async function message(ids: Ids, body: string) {
  return ids.supabase.from("parent_messages").insert({ facility_id: ids.facilityId, family_id: ids.familyId, child_id: ids.childId, kind: "food", body, created_by: ids.userId });
}
const ev = (ids: Ids, food: string, reaction: string) =>
  logEvent("food_check", "parent", { family: ids.familyId, child: ids.childId, food, reaction }, { family_id: ids.familyId, facility_id: ids.facilityId });

/** 「食べた」をつける／はずす。つけると今日の日付・問題なしで記録する（はずしても日付・様子・メモは残す） */
export async function setEaten(childId: string, foodId: string, on: boolean): Promise<Res> {
  const ids = await target(childId);
  if (!ids) return { ok: false, error: "保存できませんでした" };
  const { data: food } = await ids.supabase.from("food_check_foods").select("name").eq("labo_facility_id", ids.master).eq("labo_food_id", foodId).eq("enabled", true).limit(1).maybeSingle();
  if (!food || blockedBy(food.name, ids.allergies)) return { ok: false, error: "この食材は選べません" };
  const now = new Date().toISOString();
  if (!on) {
    const { error } = await ids.supabase.from("food_checks").update({ picked: false, updated_at: now }).eq("child_id", childId).eq("food_key", foodId);
    return error ? { ok: false, error: "保存できませんでした" } : { ok: true };
  }
  const date = todayJST();
  const { error } = await ids.supabase.from("food_checks").upsert({
    child_id: childId, food_key: foodId, label: food.name, labo_facility_id: ids.master, tried_on: date, reaction: "問題なし", picked: true, updated_at: now,
  }, { onConflict: "child_id,food_key" });
  if (error) return { ok: false, error: "保存できませんでした" };
  await ev(ids, food.name, "問題なし");
  return { ok: true, date };
}

/** 食べたときの様子を変える。「問題なし」以外は、すぐ園に知らせる */
export async function setReaction(childId: string, foodId: string, reaction: string): Promise<Res> {
  const ids = await target(childId);
  if (!ids || !REACTIONS.includes(reaction)) return { ok: false, error: "保存できませんでした" };
  const { data, error } = await ids.supabase.from("food_checks").update({ reaction, updated_at: new Date().toISOString() })
    .eq("child_id", childId).eq("food_key", foodId).select("label").single();
  if (error || !data) return { ok: false, error: "保存できませんでした" };
  if (reaction !== "問題なし") await message(ids, `おうちで「${data.label}」を食べたとき：${reaction}`);
  await ev(ids, data.label, reaction);
  return { ok: true };
}

/** メモを保存する */
export async function setMemo(childId: string, foodId: string, memo: string): Promise<Res> {
  const ids = await target(childId);
  if (!ids) return { ok: false, error: "保存できませんでした" };
  const { error } = await ids.supabase.from("food_checks").update({ memo: memo.slice(0, 300), updated_at: new Date().toISOString() }).eq("child_id", childId).eq("food_key", foodId);
  return error ? { ok: false, error: "メモを保存できませんでした" } : { ok: true };
}

/** 「園に知らせる」：最近（7日）食べた食材と、段階ごとの進み具合を園に送る */
export async function sendToNursery(childId: string): Promise<Res> {
  const ids = await target(childId);
  if (!ids) return { ok: false, error: "送れませんでした" };
  const since = new Date(Date.now() - 6 * 864e5).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });
  const { data } = await ids.supabase.from("food_checks").select("label,reaction").eq("child_id", childId).eq("labo_facility_id", ids.master)
    .eq("picked", true).gte("tried_on", since).order("tried_on");
  const recent = (data ?? []).map((x) => (x.reaction && x.reaction !== "問題なし" ? `${x.label}（${x.reaction}）` : x.label));
  const [foods, checks] = await Promise.all([loadMaster(ids.supabase, ids.master), loadChecks(ids.supabase, ids.master, [childId])]);
  const sums = summarize(foods, checks.get(childId) ?? [], ids.allergies);
  const progress = sums.filter((x) => x.total).map((x) => `${x.stage} ${x.eaten}/${x.total}`).join("・");
  const body = `おうちで食べた食材を更新しました。${recent.length ? `この1週間：${recent.join("、")}。` : ""}${progress ? `（${progress}）` : ""}`;
  const { error } = await message(ids, body);
  return error ? { ok: false, error: "送れませんでした" } : { ok: true };
}
