import { Suspense } from "react";
import { io } from "next/cache";
import { requireAdmin } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { loadFacilities } from "@/lib/admin/load";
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
  const name = (id: string | null) => facilities.find((f) => f.id === id)?.name ?? "—";
  const history = (hist ?? []).map((h) => ({ ...h, facility: name(h.facility_id) }));
  return (
    <ImportConsole
      tab={sp.tab === "menu" ? "menu" : "roster"}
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
