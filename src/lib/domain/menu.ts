import type { Child, MenuItem, ResolvedDish } from "./types";
import type { MealId } from "./constants";
import { foodsOnly } from "./ingredients";

export const NUT_KEYS = ["en", "pr", "fat", "fib", "carb", "k", "ca", "fe", "va", "b1", "b2", "vc", "salt"] as const;
export const NUT_LABELS: Record<(typeof NUT_KEYS)[number], { n: string; u: string; d: number }> = {
  en: { n: "エネルギー", u: "kcal", d: 0 }, pr: { n: "たんぱく質", u: "g", d: 1 }, fat: { n: "脂質", u: "g", d: 1 },
  fib: { n: "食物繊維", u: "g", d: 1 }, carb: { n: "炭水化物", u: "g", d: 1 }, k: { n: "カリウム", u: "mg", d: 0 },
  ca: { n: "カルシウム", u: "mg", d: 0 }, fe: { n: "鉄", u: "mg", d: 1 }, va: { n: "ビタミンA", u: "μg", d: 0 },
  b1: { n: "ビタミンB1", u: "mg", d: 2 }, b2: { n: "ビタミンB2", u: "mg", d: 2 }, vc: { n: "ビタミンC", u: "mg", d: 0 },
  salt: { n: "食塩相当量", u: "g", d: 1 },
};

const SLOT_OF: Record<MealId, string> = { lunch: "昼食", snack: "おやつ" };

/** 子どもの区分 → 献立の月齢区分 */
export function menuStageFor(child: Pick<Child, "type" | "stage">): string {
  if (child.type === "baby") return child.stage ?? "完了期";
  return child.type === "infant" ? "乳児" : "幼児";
}

const isWeekday = (d: string) => {
  const w = new Date(d + "T00:00:00").getDay();
  return w >= 1 && w <= 5;
};

/**
 * 保存されている献立（CSV のまま）を、表示・集計用に展開する（管理画面 expandItems と同じ規則）。
 * - 乳児の昼食・おやつ：同じ日の幼児の昼食・おやつを複製し、栄養値×0.8
 * - 平日：乳児の牛乳を参照元にして「牛乳（配布）」を乳児の昼食に追加（opts.milk=true のときだけ。
 *   管理画面の栄養の集計用。昼食に牛乳は付かないので、保護者・保育園の画面の料理には出さない）
 */
export function expandItems(items: MenuItem[], opts: { milk?: boolean } = {}): (MenuItem & { note?: string })[] {
  const out: (MenuItem & { note?: string })[] = [];
  const byDate = new Map<string, MenuItem[]>();
  for (const it of items) {
    if (!byDate.has(it.served_on)) byDate.set(it.served_on, []);
    byDate.get(it.served_on)!.push(it);
  }
  const milkRef = items.find((i) => i.stage === "乳児" && i.name.includes("牛乳"));
  for (const [date, list] of byDate) {
    const youji = list.filter((i) => i.stage === "幼児" && (i.slot === "昼食" || i.slot === "おやつ"));
    for (const it of list) {
      if (it.stage === "乳児" && (it.slot === "昼食" || it.slot === "おやつ")) continue;
      out.push(it);
    }
    for (const y of youji) {
      const copy: MenuItem & { note?: string } = { ...y, id: y.id + ":nyuji", stage: "乳児", note: "幼児と同じ献立（栄養価0.8倍）" };
      for (const k of NUT_KEYS) copy[k] = y[k] == null ? null : Math.round((y[k] as number) * 0.8 * 100) / 100;
      out.push(copy);
    }
    const hasMilk = list.some((i) => i.stage === "乳児" && (i.slot === "昼食" || i.slot === "おやつ") && i.name.includes("牛乳"));
    if (opts.milk && isWeekday(date) && milkRef && youji.length && !hasMilk) {
      out.push({ ...milkRef, id: `${date}:milk`, served_on: date, slot: "昼食", name: "牛乳（配布）", note: "平日に配布の牛乳", sort: 999 });
    }
  }
  return out.sort((a, b) => a.served_on.localeCompare(b.served_on) || a.sort - b.sort);
}

/** その日・その食事で、この子に出した料理（アレルギー代替つき）。試作 BF.dishesFor と同じ規則 */
export function dishesFor(child: Pick<Child, "type" | "stage" | "allergies">, items: MenuItem[], meal: MealId): ResolvedDish[] {
  const stage = menuStageFor(child);
  const slot = SLOT_OF[meal];
  const expanded = items.some((i) => i.id.endsWith(":nyuji")) ? items : expandItems(items);
  return expanded
    // 昼食に牛乳は付かない（献立Laboの栄養計算用の行）。保護者・保育園の画面の料理には出さない
    .filter((i) => i.stage === stage && i.slot === slot && !(meal === "lunch" && /^牛乳/.test(i.name)))
    .sort((a, b) => a.sort - b.sort)
    .map((d) => {
      const al = child.allergies.find((a) => d.substitutes && d.substitutes[a]);
      return {
        key: d.name,
        name: d.name,
        ing: foodsOnly(d.ingredients ?? []),
        first: !!d.is_first,
        main: !!d.is_main,
        sub: al ? { al, to: d.substitutes[al] } : null,
      };
    });
}

/** 日ごとの栄養合計（区分・食事ごと） */
export function dayNutrition(items: MenuItem[], stage: string) {
  const sum: Record<string, number> = {};
  for (const it of items.filter((i) => i.stage === stage)) {
    for (const k of NUT_KEYS) if (it[k] != null) sum[k] = (sum[k] ?? 0) + (it[k] as number);
  }
  return sum;
}
