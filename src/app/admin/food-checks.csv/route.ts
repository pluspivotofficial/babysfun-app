import { getRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/admin/load";
import { toCSV } from "@/lib/admin/csv/parse";
import { todayJST } from "@/lib/dates";
import { blockedBy, isZeroClass } from "@/lib/domain/foodcheck";

/**
 * 献立Labo に返す食材チェックの結果（BOM付き UTF-8）。0歳クラスの園児 × 保育園が使う食材マスタの食材ごとに1行。
 * 列：施設ID,施設名,月齢区分,食品群,食材ID,食材名（ここまで取り込んだCSVと同じ）,園児ID,園児名,食べた,食べた日,様子
 * アレルギーで除去中の食材は 食べた=0・様子=「除去（卵）」。?fac=<保育園のid> でその園だけ。
 */
export async function GET(req: Request) {
  const r = await getRole();
  if (r?.kind !== "admin") return new Response("forbidden", { status: 403 });
  const fac = new URL(req.url).searchParams.get("fac");
  const db = await createClient();
  let fq = db.from("facilities").select("id,code,name,labo_id,food_master").not("food_master", "is", null).order("code");
  if (fac) fq = fq.eq("id", fac);
  const { data: facs } = await fq;
  const facilities = facs ?? [];
  const ids = facilities.map((f) => f.id);
  const masters = [...new Set(facilities.map((f) => f.food_master as string))];
  const [classes, kids, foods] = ids.length ? await Promise.all([
    fetchAll<{ id: string; facility_id: string; name: string; age_label: string }>((a, b) => db.from("classes").select("id,facility_id,name,age_label").in("facility_id", ids).order("id").range(a, b)),
    fetchAll<{ id: string; facility_id: string; class_id: string | null; labo_child_id: string | null; name: string; sort: number; allergies: string[] | null }>((a, b) =>
      db.from("children").select("id,facility_id,class_id,labo_child_id,name,sort,allergies").in("facility_id", ids).eq("active", true).order("sort").order("id").range(a, b)),
    fetchAll<{ labo_facility_id: string; labo_facility_name: string; labo_food_id: string; name: string; stage: string; food_group: string; sort: number }>((a, b) =>
      db.from("food_check_foods").select("labo_facility_id,labo_facility_name,labo_food_id,name,stage,food_group,sort").in("labo_facility_id", masters).eq("enabled", true).order("labo_facility_id").order("sort").order("labo_food_id").range(a, b)),
  ]) : [[], [], []];
  const zero = new Map(classes.filter((c) => isZeroClass(c.age_label)).map((c) => [c.id, c.name]));
  const targets = kids.filter((k) => k.class_id && zero.has(k.class_id));
  const checks: { child_id: string; food_key: string; picked: boolean; tried_on: string | null; reaction: string | null; labo_facility_id: string | null }[] = [];
  for (let i = 0; i < targets.length; i += 200) {
    const part = targets.slice(i, i + 200).map((k) => k.id);
    checks.push(...await fetchAll<(typeof checks)[number]>((a, b) =>
      db.from("food_checks").select("child_id,food_key,picked,tried_on,reaction,labo_facility_id").in("child_id", part).not("labo_facility_id", "is", null).order("child_id").order("food_key").range(a, b)));
  }
  const byKey = new Map(checks.map((c) => [`${c.child_id}|${c.labo_facility_id}|${c.food_key}`, c]));
  // 前の6列は取り込んだ食材マスタのCSVと同じ（施設ID・施設名は献立Laboのマスタの値）。そのあとに園児ごとの結果
  const rows: string[][] = [["施設ID", "施設名", "月齢区分", "食品群", "食材ID", "食材名", "園児ID", "園児名", "食べた", "食べた日", "様子"]];
  for (const f of facilities) {
    const list = foods.filter((x) => x.labo_facility_id === f.food_master);
    for (const k of targets.filter((x) => x.facility_id === f.id)) {
      for (const food of list) {
        const c = byKey.get(`${k.id}|${f.food_master}|${food.labo_food_id}`);
        const bl = blockedBy(food.name, k.allergies ?? []);
        const eaten = !bl && !!c?.picked;
        rows.push([food.labo_facility_id, food.labo_facility_name, food.stage, food.food_group, food.labo_food_id, food.name, k.labo_child_id ?? "", k.name,
          eaten ? "1" : "0", eaten ? (c?.tried_on ?? "").replaceAll("-", "/") : "", eaten ? (c?.reaction ?? "") : bl ? `除去（${bl}）` : ""]);
      }
    }
  }
  const one = fac && facilities[0] ? `_${facilities[0].code}` : "";
  return new Response(toCSV(rows), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="food_check_results${one}_${todayJST()}.csv"` },
  });
}
