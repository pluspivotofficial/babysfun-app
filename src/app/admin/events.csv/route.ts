import { getRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "@/lib/admin/load";
import { toCSV } from "@/lib/admin/csv/parse";
import { todayJST } from "@/lib/dates";

/** イベントログを CSV（BOM付き UTF-8）で書き出す。列：time,event,surface,params */
export async function GET() {
  const r = await getRole();
  if (r?.kind !== "admin") return new Response("forbidden", { status: 403 });
  const db = await createClient();
  const rows = await fetchAll<{ t: string; type: string; surface: string; params: Record<string, unknown> }>((a, b) =>
    db.from("events").select("t,type,surface,params").order("t", { ascending: false }).order("id", { ascending: false }).range(a, b));
  const body = toCSV([["time", "event", "surface", "params"], ...rows.map((e) => [e.t, e.type, e.surface,
    Object.entries(e.params ?? {}).map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`).join(" ")])]);
  return new Response(body, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="ouchigohan_events_${todayJST()}.csv"` },
  });
}
