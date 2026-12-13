import { Suspense } from "react";
import { io } from "next/cache";
import { requireAdmin } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { pickDate, timeOf } from "@/lib/dates";
import { fetchAll, loadClassBars, loadOverview } from "@/lib/admin/load";
import { FacilityConsole, type FacView } from "@/components/admin/FacilityConsole";

type SP = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(props: SP) {
  return <Suspense fallback={<p className="sub">読み込み中…</p>}><Facilities {...props} /></Suspense>;
}

async function Facilities({ searchParams }: SP) {
  await io();
  await requireAdmin();
  const sp = await searchParams;
  const date = pickDate(sp.date);
  const db = await createClient();
  const ov = await loadOverview(date);
  const [bars, staff, imports, fams, members, tut, nextCode] = await Promise.all([
    loadClassBars(ov.facs.filter((f) => f.fac.status === "p0").map((f) => f.fac.id), date),
    fetchAll<{ id: string; facility_id: string; name: string; role: string; active: boolean; tutorial_done: boolean }>((a, b) =>
      db.from("staff_accounts").select("id,facility_id,name,role,active,tutorial_done").order("created_at").range(a, b)),
    fetchAll<{ facility_id: string; source: string }>((a, b) => db.from("roster_imports").select("facility_id,source").order("imported_at").range(a, b)),
    fetchAll<{ id: string; facility_id: string }>((a, b) => db.from("families").select("id,facility_id").order("id").range(a, b)),
    fetchAll<{ family_id: string }>((a, b) => db.from("family_members").select("family_id").order("family_id").range(a, b)),
    fetchAll<{ facility_id: string }>((a, b) => db.from("events").select("facility_id").eq("type", "tutorial_complete").order("id").range(a, b)),
    db.rpc("peek_facility_code").then((r) => (r.data as string) ?? ""),
  ]);
  const linked = new Set(members.map((m) => m.family_id));
  const views: FacView[] = ov.facs.map(({ fac, m, series }) => {
    const myFams = fams.filter((f) => f.facility_id === fac.id);
    const st = staff.filter((s) => s.facility_id === fac.id);
    return {
      ...fac, m: { kids: m.kids, families: m.families, kpi: m.kpi }, last: timeOf(m.lastSent), series: series.slice(-14),
      bars: bars[fac.id] ?? [],
      staff: st.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name, role: s.role })),
      setup: {
        imported: imports.some((i) => i.facility_id === fac.id && i.source === "csv") || m.kids > 0,
        families: myFams.length, linked: myFams.filter((f) => linked.has(f.id)).length,
        tutorial: st.some((s) => s.tutorial_done) || tut.some((t) => t.facility_id === fac.id),
      },
    };
  });
  const sel = typeof sp.fac === "string" ? sp.fac : undefined;
  return <FacilityConsole facs={views} nextCode={nextCode} initialSel={sel} />;
}
