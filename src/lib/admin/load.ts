import "server-only";
import { isZeroClass } from "@/lib/domain/foodcheck";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { makeCalc, shiftDay, weighted, type KpiData, type FacMetrics, type Kpis } from "./kpi";
import { KPIS } from "./constants";
import { childState } from "@/lib/domain/records";
import type { Child, MealRecord, MenuItem } from "@/lib/domain/types";

/** PostgREST の1回の上限（1000行）を超えても全部読む */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: any[] | null; error: any }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export interface FacilityRow { id: string; code: string; name: string; area: string; status: string; labo_id: string | null; food_master: string | null; created_at: string }

export async function loadFacilities(db?: SupabaseClient): Promise<FacilityRow[]> {
  const s = db ?? (await createClient());
  const { data } = await s.from("facilities").select("id,code,name,area,status,labo_id,food_master,created_at").order("code");
  return (data ?? []) as FacilityRow[];
}

export interface ClassBar { id: string; name: string; age: string; total: number; present: number; sent: number; ready: number }
export interface FacSummary { fac: FacilityRow; m: FacMetrics; series: { date: string; input: number | null; view: number | null }[] }
export interface Overview {
  date: string; days: string[]; facs: FacSummary[];
  p0: { kpi: Kpis; kids: number; families: number; loggedIn: number; weekly: number; viewedToday: number; series: { date: string; input: number | null; view: number | null }[];
    weeks: (number | null)[] };
}

const SERIES_DAYS = 30;

/** ダッシュボード・保育園管理で使う集計（全施設） */
export async function loadOverview(date: string): Promise<Overview> {
  const db = await createClient();
  const from = shiftDay(date, -(SERIES_DAYS - 1));
  const facilities = await loadFacilities(db);
  const [kidRows, recordDays, viewDays, ingDays, menuDays, activity, members, food, zeroCls] = await Promise.all([
    fetchAll<KpiData["children"][number] & { class_id: string | null }>((a, b) => db.from("children").select("id,facility_id,family_id,type,class_id").eq("active", true).neq("type", "toddler").order("id").range(a, b)),
    fetchAll<KpiData["recordDays"][number]>((a, b) => db.from("admin_record_days").select("*").gte("date", from).lte("date", date).order("date").order("facility_id").range(a, b)),
    fetchAll<KpiData["viewDays"][number]>((a, b) => db.from("admin_view_days").select("*").gte("date", from).lte("date", date).order("date").order("facility_id").range(a, b)),
    fetchAll<KpiData["ingDays"][number]>((a, b) => db.from("admin_ing_days").select("*").gte("date", from).lte("date", date).order("date").order("facility_id").range(a, b)),
    fetchAll<KpiData["menuDays"][number]>((a, b) => db.from("admin_menu_days").select("facility_id,served_on").gte("served_on", from).lte("served_on", date).order("served_on").order("facility_id").range(a, b)),
    fetchAll<KpiData["activity"][number]>((a, b) => db.from("admin_family_activity").select("*").lte("day", date).order("family_id").order("day").range(a, b)),
    fetchAll<KpiData["members"][number]>((a, b) => db.from("family_members").select("family_id,created_at").order("family_id").order("user_id").range(a, b)),
    fetchAll<{ child_id: string }>((a, b) => db.from("food_checks").select("child_id").eq("picked", true).not("labo_facility_id", "is", null).order("child_id").order("food_key").range(a, b)),
    fetchAll<{ id: string; age_label: string }>((a, b) => db.from("classes").select("id,age_label").order("id").range(a, b)),
  ]);
  const zeroIds = new Set(zeroCls.filter((c) => isZeroClass(c.age_label)).map((c) => c.id));
  const children = kidRows.map(({ class_id, ...k }) => ({ ...k, zero: !!class_id && zeroIds.has(class_id) }));
  const calc = makeCalc({ facilities, children, recordDays, viewDays, ingDays, menuDays, activity, members, foodCheckChildIds: [...new Set(food.map((f) => f.child_id))] });
  const days = Array.from({ length: SERIES_DAYS }, (_, i) => shiftDay(from, i));
  const facs: FacSummary[] = facilities.map((fac) => ({
    fac, m: calc.facility(fac.id, date), series: days.map((d) => ({ date: d, ...calc.day(fac.id, d) })),
  }));
  const p0 = facs.filter((f) => f.fac.status === "p0");
  const kpi = Object.fromEntries(KPIS.map((k) => [k.id, weighted(p0.map((f) => ({ v: f.m.kpi[k.id], w: f.m.kids })))])) as Kpis;
  const series = days.map((d, i) => ({
    date: d,
    input: weighted(p0.map((f) => ({ v: f.series[i].input, w: f.m.kids }))),
    view: weighted(p0.map((f) => ({ v: f.series[i].view, w: f.m.kids }))),
  }));
  // 直近4週（基準日から7日ずつ）の入力率の平均（園の日だけ）
  const weeks = [0, 1, 2, 3].map((w) => {
    const vs = series.slice(SERIES_DAYS - 7 * (w + 1), SERIES_DAYS - 7 * w).map((s) => s.input).filter((v): v is number => v != null);
    return vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : null;
  }).reverse();
  const sum = (k: "kids" | "families" | "loggedIn" | "weekly" | "viewedToday") => p0.reduce((a, f) => a + f.m[k], 0);
  return { date, days, facs, p0: { kpi, kids: sum("kids"), families: sum("families"), loggedIn: sum("loggedIn"), weekly: sum("weekly"), viewedToday: sum("viewedToday"), series, weeks } };
}

/** 施設のクラス別（その日の配信済み・入力済み・出席） */
export async function loadClassBars(facilityIds: string[], date: string): Promise<Record<string, ClassBar[]>> {
  if (!facilityIds.length) return {};
  const db = await createClient();
  const [{ data: classes }, kids, recs, items] = await Promise.all([
    db.from("classes").select("id,facility_id,name,age_label,sort").in("facility_id", facilityIds).order("sort"),
    fetchAll<Child>((a, b) => db.from("children").select("*").in("facility_id", facilityIds).eq("active", true).neq("type", "toddler").order("id").range(a, b)),
    fetchAll<MealRecord>((a, b) => db.from("meal_records").select("*").in("facility_id", facilityIds).eq("date", date).order("id").range(a, b)),
    fetchAll<MenuItem>((a, b) => db.from("menu_items").select("*").in("facility_id", facilityIds).eq("served_on", date).order("id").range(a, b)),
  ]);
  const out: Record<string, ClassBar[]> = {};
  for (const fid of facilityIds) {
    const its = items.filter((i) => i.facility_id === fid);
    const bars: ClassBar[] = [];
    for (const c of (classes ?? []).filter((x) => x.facility_id === fid)) {
      const ks = kids.filter((k) => k.class_id === c.id);
      if (!ks.length) continue;
      const st = ks.map((k) => childState(k, recs.find((r) => r.child_id === k.id) ?? null, its));
      bars.push({ id: c.id, name: c.name, age: c.age_label, total: ks.length, present: st.filter((s) => s !== "absent").length,
        sent: st.filter((s) => s === "sent").length, ready: st.filter((s) => s === "ready" || s === "edited").length });
    }
    out[fid] = bars;
  }
  return out;
}
