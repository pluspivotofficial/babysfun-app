import { Suspense } from "react";
import { io } from "next/cache";
import { requireAdmin } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, loadFacilities } from "@/lib/admin/load";
import { isZeroClass } from "@/lib/domain/foodcheck";
import { todayJST } from "@/lib/dates";
import { ImportConsole } from "@/components/admin/ImportConsole";

type SP = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(props: SP) {
  return <Suspense fallback={<p className="sub">読み込み中…</p>}><Import {...props} /></Suspense>;
}

async function Import({ searchParams }: SP) {
  await io();
  await requireAdmin();
  const sp = await searchParams;
  const db = await createClient();
  const [facilities, { data: hist }, { data: menus }, { count }] = await Promise.all([
    loadFacilities(db),
    db.from("roster_imports").select("id,imported_at,file_name,source,facility_id,new_count,update_count,retire_count,out_count").order("imported_at", { ascending: false }).limit(20),
    db.from("menu_imports").select("id,facility_id,year_month,file_name,imported_at").order("imported_at", { ascending: false }).limit(100),
    db.from("children").select("id", { count: "exact", head: true }).eq("active", true),
  ]);
  const menuCounts = await Promise.all((menus ?? []).map(async (m) => {
    const { count: n } = await db.from("menu_items").select("id", { count: "exact", head: true }).eq("menu_import_id", m.id);
    return n ?? 0;
  }));
  const food = await loadFoodMaster(db, facilities);
  const name = (id: string | null) => facilities.find((f) => f.id === id)?.name ?? "—";
  const history = (hist ?? []).map((h) => ({ ...h, facility: name(h.facility_id) }));
  return (
    <ImportConsole
      tab={sp.tab === "menu" ? "menu" : sp.tab === "food" ? "food" : "roster"}
      food={food}
      facilities={facilities.map((f) => ({ id: f.id, code: f.code, name: f.name, status: f.status }))}
      history={history}
      lastCsv={history.find((h) => h.source === "csv") ?? null}
      activeKids={count ?? 0}
      nextUpdate={nextApril(todayJST())}
      menus={(menus ?? []).map((m, i) => ({ ...m, facility: name(m.facility_id), items: menuCounts[i] }))}
    />
  );
}

/** 次の4月（進級・クラス替え） */
const nextApril = (d: string) => `${+d.slice(0, 4) + (+d.slice(5, 7) >= 4 ? 1 : 0)}/04`;

type DB = Awaited<ReturnType<typeof createClient>>;
/** 食材チェックのタブ：保育園ごとの0歳クラスの園児数・チェックした園児数、取り込み済みのマスタ */
async function loadFoodMaster(db: DB, facilities: Awaited<ReturnType<typeof loadFacilities>>) {
  const [classes, kids, checks, foods, imps] = await Promise.all([
    fetchAll<{ id: string; facility_id: string; name: string; age_label: string; sort: number }>((a, b) => db.from("classes").select("id,facility_id,name,age_label,sort").order("id").range(a, b)),
    fetchAll<{ id: string; facility_id: string; class_id: string | null }>((a, b) => db.from("children").select("id,facility_id,class_id").eq("active", true).order("id").range(a, b)),
    fetchAll<{ child_id: string }>((a, b) => db.from("food_checks").select("child_id").eq("picked", true).not("labo_facility_id", "is", null).order("child_id").order("food_key").range(a, b)),
    fetchAll<{ labo_facility_id: string; labo_facility_name: string; stage: string }>((a, b) => db.from("food_check_foods").select("labo_facility_id,labo_facility_name,stage").order("labo_facility_id").order("labo_food_id").range(a, b)),
    db.from("food_check_imports").select("labo_facility_id,imported_at").order("imported_at", { ascending: false }).limit(200),
  ]);
  const zero = new Set(classes.filter((c) => isZeroClass(c.age_label)).map((c) => c.id));
  const checked = new Set(checks.map((c) => c.child_id));
  const masters = new Map<string, { laboId: string; name: string; count: number; byStage: Record<string, number>; importedAt: string | null }>();
  for (const f of foods) {
    let m = masters.get(f.labo_facility_id);
    if (!m) { m = { laboId: f.labo_facility_id, name: f.labo_facility_name, count: 0, byStage: {}, importedAt: imps.data?.find((i) => i.labo_facility_id === f.labo_facility_id)?.imported_at ?? null }; masters.set(f.labo_facility_id, m); }
    m.count++; m.byStage[f.stage] = (m.byStage[f.stage] ?? 0) + 1;
  }
  return {
    facilities: facilities.map((f) => {
      const z = kids.filter((k) => k.facility_id === f.id && k.class_id && zero.has(k.class_id));
      const cls = classes.filter((c) => c.facility_id === f.id).sort((p, q) => p.sort - q.sort)
        .map((c) => ({ id: c.id, name: c.name, age: c.age_label, kids: kids.filter((k) => k.class_id === c.id).length }));
      return { id: f.id, code: f.code, name: f.name, food_master: f.food_master, zeroKids: z.length, checked: z.filter((k) => checked.has(k.id)).length, classes: cls };
    }),
    masters: [...masters.values()],
  };
}
