import { Suspense } from "react";
import Link from "next/link";
import { io } from "next/cache";
import { requireAdmin } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { fetchAll, loadFacilities } from "@/lib/admin/load";
import type { MenuItem } from "@/lib/domain/types";
import { MenuConsole } from "@/components/admin/MenuConsole";

type SP = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(props: SP) {
  return <Suspense fallback={<p className="sub">読み込み中…</p>}><Menu {...props} /></Suspense>;
}

async function Menu({ searchParams }: SP) {
  await io();
  await requireAdmin();
  const sp = await searchParams;
  const db = await createClient();
  const [facilities, days] = await Promise.all([
    loadFacilities(db),
    fetchAll<{ facility_id: string; served_on: string; n: number }>((a, b) => db.from("admin_menu_days").select("*").order("facility_id").order("served_on").range(a, b)),
  ]);
  const months = new Map<string, Set<string>>();
  for (const d of days) { if (!months.has(d.facility_id)) months.set(d.facility_id, new Set()); months.get(d.facility_id)!.add(d.served_on.slice(0, 7)); }
  const withMenu = facilities.filter((f) => months.has(f.id));
  const header = (
    <div className="ph">
      <div><h1>献立</h1><p>献立Laboから取り込んだ献立です。月齢区分を選ぶと、日ごとの献立と栄養価が見られます。</p></div>
      <div className="acts"><Link className="btn" href="/admin/import?tab=menu">献立を取り込む</Link></div>
    </div>
  );
  if (!withMenu.length) return <>{header}<div className="card"><p className="p">まだ献立がありません。「データ取り込み」→「献立」から、献立Laboの献立CSVを取り込んでください。</p></div></>;
  const fac = withMenu.find((f) => f.id === sp.fac) ?? withMenu.find((f) => f.status === "p0") ?? withMenu[0];
  const ms = [...months.get(fac.id)!].sort();
  const ym = typeof sp.ym === "string" && ms.includes(sp.ym) ? sp.ym : ms[ms.length - 1];
  const [y, m] = ym.split("-").map(Number);
  const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const [items, { data: imp }, kids] = await Promise.all([
    fetchAll<MenuItem>((a, b) => db.from("menu_items").select("*").eq("facility_id", fac.id).gte("served_on", `${ym}-01`).lte("served_on", end).order("served_on").order("sort").order("id").range(a, b)),
    db.from("menu_imports").select("imported_at,file_name").eq("facility_id", fac.id).eq("year_month", ym).maybeSingle(),
    fetchAll<{ id: string; name: string; call_name: string; allergies: string[] }>((a, b) => db.from("children").select("id,name,call_name,allergies").eq("facility_id", fac.id).eq("active", true).neq("allergies", "{}").order("id").range(a, b)),
  ]);
  return (
    <>
      {header}
      <MenuConsole
        key={`${fac.id}|${ym}`}
        facilities={withMenu.map((f) => ({ id: f.id, code: f.code, name: f.name }))} fac={{ id: fac.id, code: fac.code, name: fac.name }}
        months={ms} ym={ym} items={items.map((i) => ({ ...i, en: num(i.en), pr: num(i.pr), fat: num(i.fat), salt: num(i.salt), ca: num(i.ca), fe: num(i.fe) }))}
        imported={imp ? { at: imp.imported_at, file: imp.file_name } : null}
        kids={kids.map((k) => ({ name: k.call_name || k.name, allergies: k.allergies }))}
      />
    </>
  );
}
const num = (v: unknown) => (v == null ? null : Number(v));
