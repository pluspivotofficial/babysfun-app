import type { Child, MealRecord, MenuItem, MealsData } from "./types";
import { dishesFor } from "./menu";
import type { MealId } from "./constants";

export const emptyMeals = (): MealsData => ({ lunch: {}, snack: {} });

export function mealDone(child: Child, rec: Pick<MealRecord, "meals"> | null, items: MenuItem[], meal: MealId) {
  if (!rec) return false;
  const m = rec.meals?.[meal] ?? {};
  const ds = dishesFor(child, items, meal);
  return ds.length > 0 && ds.every((d) => m[d.key]?.a);
}

export type ChildState = "absent" | "sent" | "edited" | "ready" | "todo";
/** 試作 childState：欠席 > 配信済み > 修正あり > 昼食が全部入力済み（配信できる） > 未入力 */
export function childState(child: Child, rec: MealRecord | null, items: MenuItem[]): ChildState {
  if (rec?.absent) return "absent";
  if (rec?.status === "sent") return "sent";
  if (rec?.status === "edited") return "edited";
  if (mealDone(child, rec, items, "lunch")) return "ready";
  return "todo";
}

export const STATE_LABEL: Record<ChildState, string> = {
  absent: "欠席", sent: "配信済み", edited: "修正あり（再配信が必要）", ready: "配信できます", todo: "未入力",
};

/** ミルクを出す子：離乳食で完了期より前 */
export const needsMilk = (c: Pick<Child, "type" | "stage">) => c.type === "baby" && c.stage !== "完了期";
