"use server";
import { createClient } from "@/lib/supabase/server";
import { logEvent } from "@/lib/events";
import { loadFamily } from "@/lib/parent/load";
import { planDates } from "@/lib/parent/b/plan";
import { revalidatePath } from "next/cache";

// 買い物リスト：チェック（shopping_checks）と、レシピから追加した材料（shopping_items）
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d);

export async function setShopCheck(weekStart: string, itemId: string, checked: boolean) {
  if (!isDate(weekStart) || !/^[\w:-]{1,64}$/.test(itemId)) return { ok: false as const };
  const ctx = await loadFamily();
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_checks")
    .upsert({ family_id: ctx.family.id, week_start: weekStart, item_id: itemId, checked, updated_at: new Date().toISOString() });
  return { ok: !error };
}

/** 材料を買い物リストに追加（今夜の1品・レシピ・園の作り方から）。date は画面の基準日（作り置きの週を決める） */
export async function addShopItems(date: string, source: string, items: [string, string][]) {
  if (!isDate(date) || !items.length) return { ok: false as const, added: 0 };
  const ctx = await loadFamily();
  const weekStart = planDates(date).weekStart;
  const supabase = await createClient();
  const rows = items.slice(0, 30).map(([name, qty]) => ({ family_id: ctx.family.id, week_start: weekStart, name: name.slice(0, 60), qty: qty.slice(0, 30), source: source.slice(0, 60) }));
  const { error } = await supabase.from("shopping_items").upsert(rows, { onConflict: "family_id,week_start,name,source", ignoreDuplicates: true });
  revalidatePath("/app/shop");
  return { ok: !error, added: error ? 0 : rows.length };
}

export async function removeShopItem(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("shopping_items").delete().eq("id", id);
  revalidatePath("/app/shop");
  return { ok: !error };
}

/** カット食材セット：テスト版では注文しない。shop_click を記録する */
export async function shopClick(product: string, params: Record<string, unknown>) {
  const ctx = await loadFamily();
  await logEvent("shop_click", "parent", { family: ctx.family.id, product, test: true, ...params }, { family_id: ctx.family.id, facility_id: ctx.family.facility_id });
}
