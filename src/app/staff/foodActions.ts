"use server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRole } from "@/lib/auth/roles";
import { isFcStage, normFood, type FcFood } from "@/lib/domain/foodcheck";

type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };

/** ログイン中の職員と、その園の食材マスタ（献立Labo の施設ID） */
async function me() {
  const r = await getRole();
  if (r?.kind !== "staff") return null;
  const db = await createClient();
  const { data } = await db.from("facilities").select("food_master").eq("id", r.staff.facility_id).single();
  const master = (data?.food_master as string | null) ?? null;
  return master ? { staff: r.staff, master } : null;
}

async function log(action: string, ctx: { staff: { id: string; facility_id: string }; master: string }, params: Record<string, unknown>) {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  await db.from("events").insert({ type: "food_master_edit", surface: "staff", user_id: user?.id, facility_id: ctx.staff.facility_id, staff_id: ctx.staff.id, params: { master: ctx.master, action, ...params } });
}

/** 食材の有効・無効（園長だけ）。無効の食材は保護者アプリに出さない */
export async function setFoodEnabled(stage: string, foodId: string, enabled: boolean): Promise<Res> {
  const ctx = await me();
  if (!ctx) return { ok: false, error: "この園には食材マスタがありません" };
  if (ctx.staff.role !== "admin") return { ok: false, error: "有効・無効を変えられるのは園長だけです" };
  if (!isFcStage(stage)) return { ok: false, error: "段階がちがいます" };
  const db = createAdminClient();
  const { data, error } = await db.from("food_check_foods").update({ enabled }).eq("labo_facility_id", ctx.master).eq("stage", stage).eq("labo_food_id", foodId).select("name");
  if (error || !data?.length) return { ok: false, error: "保存できませんでした" };
  await log(enabled ? "enable" : "disable", ctx, { stage, food: foodId });
  return { ok: true };
}

export interface FoodHit { id: string; name: string; group: string; stages: string[] }

/** 食材をさがす（献立Labo から取り込んだ食材マスタ全体から。ひらがな・カタカナはどちらでも） */
export async function searchFoods(q: string): Promise<Res<{ hits: FoodHit[] }>> {
  const ctx = await me();
  if (!ctx) return { ok: false, error: "この園には食材マスタがありません" };
  const n = normFood(q.normalize("NFKC"));
  if (!n) return { ok: true, hits: [] };
  const kata = n.replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  const like = (s: string) => `%${s.replace(/[%_,()]/g, "")}%`;
  const db = await createClient();
  const { data, error } = await db.from("food_check_foods").select("labo_facility_id,labo_food_id,name,food_group,stage")
    .or(`name.ilike.${like(n)},name.ilike.${like(kata)},name.ilike.${like(q.trim())}`).limit(400);
  if (error) return { ok: false, error: "さがせませんでした" };
  const map = new Map<string, FoodHit>();
  for (const r of data ?? []) {
    const k = `${r.labo_food_id}|${r.name}`;
    const h: FoodHit = map.get(k) ?? { id: r.labo_food_id, name: r.name, group: r.food_group, stages: [] };
    if (r.labo_facility_id === ctx.master && !h.stages.includes(r.stage)) h.stages.push(r.stage);
    map.set(k, h);
  }
  // 名前が検索語で始まるもの → 短い名前の順
  const hits = [...map.values()].sort((a, b) => {
    const sa = normFood(a.name).startsWith(n) ? 0 : 1, sb = normFood(b.name).startsWith(n) ? 0 : 1;
    return sa - sb || a.name.length - b.name.length || a.name.localeCompare(b.name, "ja");
  }).slice(0, 30);
  return { ok: true, hits };
}

/** 段階に食材を追加する（園長だけ）。すでにあって無効なら有効にもどす */
export async function addFood(stage: string, hit: { id: string; name: string }): Promise<Res<{ food: FcFood }>> {
  const ctx = await me();
  if (!ctx) return { ok: false, error: "この園には食材マスタがありません" };
  if (ctx.staff.role !== "admin") return { ok: false, error: "食材を追加できるのは園長だけです" };
  if (!isFcStage(stage)) return { ok: false, error: "段階がちがいます" };
  const db = createAdminClient();
  // 取り込んだマスタにある食材だけ（献立Labo の食材IDで書き出せるように）
  const { data: src } = await db.from("food_check_foods").select("labo_food_id,name,food_group,labo_facility_name").eq("labo_food_id", hit.id).eq("name", hit.name).limit(1).maybeSingle();
  if (!src) return { ok: false, error: "その食材が見つかりません" };
  const { data: same } = await db.from("food_check_foods").select("enabled,sort").eq("labo_facility_id", ctx.master).eq("stage", stage).eq("labo_food_id", hit.id).maybeSingle();
  if (same?.enabled) return { ok: false, error: "この段階にもう入っています" };
  if (same) {
    const { error } = await db.from("food_check_foods").update({ enabled: true }).eq("labo_facility_id", ctx.master).eq("stage", stage).eq("labo_food_id", hit.id);
    if (error) return { ok: false, error: "追加できませんでした" };
    await log("enable", ctx, { stage, food: hit.id });
    return { ok: true, food: { id: src.labo_food_id, name: src.name, stage, group: src.food_group, sort: same.sort, enabled: true } };
  }
  const [{ data: last }, { data: nm }] = await Promise.all([
    db.from("food_check_foods").select("sort").eq("labo_facility_id", ctx.master).order("sort", { ascending: false }).limit(1).maybeSingle(),
    db.from("food_check_foods").select("labo_facility_name").eq("labo_facility_id", ctx.master).limit(1).maybeSingle(),
  ]);
  const sort = (last?.sort ?? 0) + 1;
  const { error } = await db.from("food_check_foods").insert({
    labo_facility_id: ctx.master, labo_facility_name: nm?.labo_facility_name ?? "", labo_food_id: src.labo_food_id, name: src.name,
    stage, food_group: src.food_group, sort, added: true, enabled: true,
  });
  if (error) return { ok: false, error: "追加できませんでした" };
  await log("add", ctx, { stage, food: hit.id });
  return { ok: true, food: { id: src.labo_food_id, name: src.name, stage, group: src.food_group, sort, enabled: true, added: true } };
}
