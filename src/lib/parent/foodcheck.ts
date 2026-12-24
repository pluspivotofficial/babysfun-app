import "server-only";
import { createClient } from "@/lib/supabase/server";
import { focusStage, isFcStage, summarize, totals, type FcCheck, type FcFood } from "@/lib/domain/foodcheck";
import type { Child } from "@/lib/domain/types";

type DB = Awaited<ReturnType<typeof createClient>>;

/** 食材マスタ（献立Labo の施設ID）の食材を読む。ふだんは有効なものだけ、all で無効にしたものも */
export async function loadMaster(db: DB, master: string, opts: { all?: boolean } = {}): Promise<FcFood[]> {
  const out: FcFood[] = [];
  for (let a = 0; ; a += 1000) {
    let q = db.from("food_check_foods").select("labo_food_id,name,stage,food_group,sort,enabled,added").eq("labo_facility_id", master);
    if (!opts.all) q = q.eq("enabled", true);
    const { data } = await q.order("sort").order("labo_food_id").range(a, a + 999);
    for (const r of data ?? []) if (isFcStage(r.stage)) out.push({ id: r.labo_food_id, name: r.name, stage: r.stage, group: r.food_group, sort: r.sort, enabled: r.enabled, added: r.added });
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** 子ども（複数可）の記録。マスタの食材だけ */
export async function loadChecks(db: DB, master: string, childIds: string[]): Promise<Map<string, FcCheck[]>> {
  const m = new Map<string, FcCheck[]>(childIds.map((id) => [id, []]));
  if (!childIds.length) return m;
  for (let a = 0; ; a += 1000) {
    const { data } = await db.from("food_checks").select("child_id,food_key,picked,tried_on,reaction,memo,updated_at").in("child_id", childIds).eq("labo_facility_id", master)
      .order("child_id").order("food_key").range(a, a + 999);
    for (const r of data ?? []) m.get(r.child_id)?.push({ id: r.food_key, eaten: !!r.picked, date: r.tried_on, reaction: r.reaction, memo: r.memo ?? "", at: r.updated_at });
    if (!data || data.length < 1000) break;
  }
  return m;
}

/** 1人分の食材チェック（保護者アプリ） */
export async function childFoodCheck(k: Pick<Child, "id" | "allergies" | "stage">, master: string) {
  const db = await createClient();
  const [foods, checks] = await Promise.all([loadMaster(db, master), loadChecks(db, master, [k.id])]);
  const list = checks.get(k.id) ?? [];
  const sums = summarize(foods, list, k.allergies ?? []);
  const last = list.filter((c) => c.eaten && c.date).sort((a, b) => `${b.date}|${b.at ?? ""}`.localeCompare(`${a.date}|${a.at ?? ""}`))[0];
  const lastFood = last ? foods.find((f) => f.id === last.id) : undefined;
  return {
    sums, checks: list, focus: focusStage(sums, k.stage), ...totals(sums),
    last: last && lastFood ? { label: lastFood.name, date: last.date!, reaction: last.reaction } : null,
  };
}
