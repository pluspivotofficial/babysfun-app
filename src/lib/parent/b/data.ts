import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays } from "@/lib/dates";
import { ageLabel } from "@/lib/domain/age";
import { dishesFor } from "@/lib/domain/menu";
import type { Child, MenuItem, Publication } from "@/lib/domain/types";
import { FOODS, foodFromRow, history, type DayNut, type Food, type HomeLogLite, type NutChild, type PubLite } from "@/lib/domain/nutrition";
import { loadMenuDays, loadMenuItems, loadRecords } from "@/lib/parent/record";
import { recordable } from "@/lib/parent/labels";
import type { FamilyCtx } from "@/lib/parent/load";
import { pickTonight, type KidLite } from "./plan";

// 保護者アプリ（後半）のサーバー側の読み込み

type Kid = FamilyCtx["children"][number];

/** 栄養計算用：園で出している段階（children.stage）を優先する（§1.1 bfKid） */
export const nutChild = (k: Pick<Child, "type" | "stage" | "home_stage" | "allergies">): NutChild => ({
  type: k.type, stage: k.stage ?? k.home_stage, allergies: k.allergies,
});
/** 取り分け・レシピ用：おうちの段階（home_stage）を使う */
export const kidLite = (k: Child): KidLite => ({
  call: k.call_name || k.name, type: k.type, stage: k.home_stage ?? k.stage, age: ageLabel(k), allergies: k.allergies,
});

/**
 * おうちごはん記録・栄養レポートで表示する子：?kid=N（家族の子の番号）。toddler なら最初の recordable の子。
 * recordable の子がいない家庭では null。
 */
export function pickRecordKid(children: Kid[], kidParam: string | string[] | undefined): { index: number; child: Kid } | null {
  const n = Number(Array.isArray(kidParam) ? kidParam[0] : kidParam);
  const i = Number.isInteger(n) && n >= 0 && n < children.length ? n : 0;
  if (children[i] && recordable(children[i])) return { index: i, child: children[i] };
  const j = children.findIndex(recordable);
  return j < 0 ? null : { index: j, child: children[j] };
}

/** foods テーブル（なければ固定の食品表） */
export async function loadFoods(): Promise<Food[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("foods").select("*").order("sort");
  return data?.length ? data.map(foodFromRow) : FOODS;
}

/** 栄養の日ごとのデータ（記録のない日はサンプルで埋めない） */
export async function loadHistory(child: Child, end: string, days: number, foods: Food[]): Promise<DayNut[]> {
  const from = addDays(end, -(days - 1));
  const supabase = await createClient();
  const [{ data: pubs }, { data: logs }, items] = await Promise.all([
    supabase.from("meal_record_publications").select("child_id,date,payload,sent_at").eq("child_id", child.id).gte("date", from).lte("date", end),
    supabase.from("home_logs").select("date,food_id,amount").eq("child_id", child.id).gte("date", from).lte("date", end).not("food_id", "is", null),
    loadMenuItems(child.facility_id, from, end),
  ]);
  const pubMap = new Map<string, PubLite>();
  const keyMap = new Map<string, { lunch: string[]; snack: string[] }>();
  for (const p of (pubs ?? []) as Publication[]) {
    pubMap.set(p.date, { meals: p.payload?.meals ?? {}, milk: p.payload?.milk ?? [] });
    const dayItems = items.filter((i: MenuItem) => i.served_on === p.date);
    if (dayItems.length) keyMap.set(p.date, { lunch: dishesFor(child, dayItems, "lunch").map((d) => d.key), snack: dishesFor(child, dayItems, "snack").map((d) => d.key) });
  }
  const logMap = new Map<string, HomeLogLite[]>();
  for (const l of logs ?? []) {
    if (!logMap.has(l.date)) logMap.set(l.date, []);
    logMap.get(l.date)!.push({ food_id: l.food_id, amount: Number(l.amount) });
  }
  return history(nutChild(child), end, days, { pubs: pubMap, logs: logMap, dishKeys: keyMap }, foods);
}

/** 家族の人数 */
export function headcount(ctx: FamilyCtx) {
  const kids = ctx.children;
  return {
    adults: ctx.family.adults,
    kids: kids.length,
    infant: kids.filter((k) => k.type === "infant").length,
    toddler: kids.filter((k) => k.type === "toddler").length,
    baby: kids.filter((k) => k.type === "baby").length,
  };
}

/** 作り置きの「しっかり5品／軽く2品」（未保存なら full） */
export async function loadPlanMode(familyId: string, weekStart: string): Promise<"full" | "light"> {
  const supabase = await createClient();
  const { data } = await supabase.from("meal_plans").select("mode").eq("family_id", familyId).eq("week_start", weekStart).maybeSingle();
  return data?.mode === "light" ? "light" : "full";
}

/** 計測イベントの共通の ids */
export const eventIds = (ctx: FamilyCtx) => ({ family_id: ctx.family.id, facility_id: ctx.family.facility_id });

/**
 * 今夜の1品（§4.7）：園の今日の献立（主なたんぱく源）・今日残した食材・家族全員のアレルギー・baby の段階から1品を選ぶ。
 * ホームの「今夜の1品（小）」でも使える。
 */
export async function loadTonight(ctx: FamilyCtx, date: string, foods?: Food[]) {
  const [items, days, fs] = await Promise.all([
    loadMenuItems(ctx.family.facility_id, date, date),
    loadMenuDays(ctx.family.facility_id, date, date),
    foods ? Promise.resolve(foods) : loadFoods(),
  ]);
  const recs = await loadRecords(ctx.children, date, items);
  const allergies = [...new Set(ctx.children.flatMap((k) => k.allergies))];
  const pick = pickTonight({
    date,
    kids: ctx.children.map((k) => ({ ...kidLite(k), recordable: recordable(k) })),
    familyAllergies: allergies,
    // 献立の主なたんぱく源は幼児・乳児の献立のもの。離乳食の子だけの家庭では使わない
    lunchProtein: ctx.children.some((k) => k.type !== "baby") ? days[0]?.protein ?? null : null,
    left: ctx.children.filter((k) => recs[k.id]?.left.length).map((k) => ({ call: k.call_name, foods: recs[k.id]!.left })),
    foods: fs,
  });
  return { pick, allergies, lunchProtein: days[0]?.protein ?? null, records: recs, foods: fs };
}
