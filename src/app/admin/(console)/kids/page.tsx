import { Suspense } from "react";
import { io } from "next/cache";
import { requireAdmin } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { todayJST } from "@/lib/dates";
import { fetchAll, loadFacilities } from "@/lib/admin/load";
import { KidsConsole, type KidRow, type FamRow } from "@/components/admin/KidsConsole";

type SP = { searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(props: SP) {
  return <Suspense fallback={<p className="sub">読み込み中…</p>}><Kids {...props} /></Suspense>;
}

async function Kids({ searchParams }: SP) {
  await io();
  await requireAdmin();
  const sp = await searchParams;
  const db = await createClient();
  const facilities = await loadFacilities(db);
  const fac = facilities.find((f) => f.id === sp.fac) ?? facilities.find((f) => f.status === "p0") ?? facilities[0];
  if (!fac) return <p className="sub">保育園がまだありません。</p>;
  const [{ data: classes }, kids, fams] = await Promise.all([
    db.from("classes").select("id,name,age_label,sort").eq("facility_id", fac.id).order("sort").order("name"),
    fetchAll<KidRow>((a, b) => db.from("children").select("id,labo_child_id,name,call_name,sex,birth_date,age_label,type,stage,allergies,height_cm,weight_kg,class_id,family_id,active,sort")
      .eq("facility_id", fac.id).order("sort").order("name").range(a, b)),
    fetchAll<Omit<FamRow, "linked">>((a, b) => db.from("families").select("id,invite_code,labo_family_id,last_name").eq("facility_id", fac.id).order("created_at").range(a, b)),
  ]);
  const famIds = fams.map((f) => f.id);
  const members = famIds.length ? await fetchAll<{ family_id: string }>((a, b) => db.from("family_members").select("family_id").in("family_id", famIds).order("family_id").range(a, b)) : [];
  const linked = new Set(members.map((m) => m.family_id));
  return (
    <KidsConsole
      key={fac.id}
      facilities={facilities.map((f) => ({ id: f.id, code: f.code, name: f.name }))}
      fac={{ id: fac.id, code: fac.code, name: fac.name }}
      classes={classes ?? []} kids={kids} today={todayJST()}
      families={fams.map((f) => ({ ...f, linked: linked.has(f.id) }))}
    />
  );
}
