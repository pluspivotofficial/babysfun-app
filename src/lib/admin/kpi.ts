// KPI の計算（純粋関数）。式は constants.ts の KPIS[].formula と同じ。
import type { KpiId } from "./constants";

export interface KFacility { id: string; status: string }
export interface KChild { id: string; facility_id: string; family_id: string | null; type: string; /** 0歳クラスか（食材チェックの対象） */ zero?: boolean }
export interface KRecordDay { facility_id: string; date: string; absent: number; sent: number; ontime: number; last_sent: string | null }
export interface KViewDay { facility_id: string; date: string; sent_families: number; viewed_families: number }
export interface KIngDay { facility_id: string; date: string; partial: number; with_left: number }
export interface KActivity { family_id: string; day: string; viewed: boolean; food: boolean }
export interface KpiData {
  facilities: KFacility[];
  children: KChild[];                     // 在園の0〜2歳児（toddler を除く）
  recordDays: KRecordDay[]; viewDays: KViewDay[]; ingDays: KIngDay[];
  menuDays: { facility_id: string; served_on: string }[];
  activity: KActivity[];                  // 保護者画面のイベントがある家庭×日（JST）
  members: { family_id: string; created_at: string }[];
  foodCheckChildIds: string[];
}
export type Kpis = Record<KpiId, number | null>;
export interface FacMetrics {
  kids: number; families: number; present: number | null; sent: number | null; ontime: number | null;
  loggedIn: number; weekly: number; viewedToday: number; sentFamilies: number; lastSent: string | null;
  serviceDay: boolean; kpi: Kpis;
  /** 分子／分母（計測・検証用） */
  parts: Record<KpiId, [number, number] | null>;
}

const dayNum = (d: string) => Math.round(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5);
export const shiftDay = (d: string, n: number) => new Date((dayNum(d) + n) * 864e5).toISOString().slice(0, 10);
const jstDay = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export function makeCalc(data: KpiData) {
  const kidsBy = new Map<string, KChild[]>();
  for (const c of data.children) { if (!kidsBy.has(c.facility_id)) kidsBy.set(c.facility_id, []); kidsBy.get(c.facility_id)!.push(c); }
  const key = (f: string, d: string) => `${f}|${d}`;
  const rec = new Map(data.recordDays.map((r) => [key(r.facility_id, r.date), r]));
  const view = new Map(data.viewDays.map((r) => [key(r.facility_id, r.date), r]));
  const ing = new Map(data.ingDays.map((r) => [key(r.facility_id, r.date), r]));
  const menu = new Set(data.menuDays.map((m) => key(m.facility_id, m.served_on)));
  const actBy = new Map<string, KActivity[]>();
  for (const a of data.activity) { if (!actBy.has(a.family_id)) actBy.set(a.family_id, []); actBy.get(a.family_id)!.push(a); }
  const joined = new Map<string, string>();
  for (const m of data.members) { const d = jstDay(m.created_at); const p = joined.get(m.family_id); if (!p || d < p) joined.set(m.family_id, d); }
  const foodKids = new Set(data.foodCheckChildIds);

  const isService = (fid: string, date: string) => menu.has(key(fid, date)) || rec.has(key(fid, date));

  /** その日の入力率・閲覧率（30日推移用） */
  function day(fid: string, date: string) {
    const kids = kidsBy.get(fid)?.length ?? 0;
    if (!kids || !isService(fid, date)) return { input: null, view: null };
    const r = rec.get(key(fid, date));
    const present = kids - (r?.absent ?? 0);
    const v = view.get(key(fid, date));
    return { input: ratio(r?.sent ?? 0, present), view: v ? ratio(v.viewed_families, v.sent_families) : null };
  }

  function facility(fid: string, date: string): FacMetrics {
    const kids = kidsBy.get(fid) ?? [];
    const fams = [...new Set(kids.map((k) => k.family_id).filter((x): x is string => !!x))];
    const service = kids.length > 0 && isService(fid, date);
    const r = rec.get(key(fid, date));
    const present = service ? kids.length - (r?.absent ?? 0) : null;
    const sent = service ? r?.sent ?? 0 : null;
    const ontime = service ? r?.ontime ?? 0 : null;
    const v = view.get(key(fid, date));
    const g = ing.get(key(fid, date));
    const acts = (f: string) => (actBy.get(f) ?? []).filter((a) => a.day <= date);
    const firstDay = (f: string) => {
      const ds = acts(f).map((a) => a.day);
      const j = joined.get(f);
      if (j && j <= date) ds.push(j);
      return ds.length ? ds.sort()[0] : null;
    };
    const loggedIn = fams.filter((f) => firstDay(f) != null).length;
    const from7 = shiftDay(date, -6);
    const weekly = fams.filter((f) => acts(f).some((a) => a.day >= from7)).length;
    // 4週継続：初回から27日以上たった家庭のうち、22〜28日目（差21〜27日）に開いた家庭
    let retElig = 0, retOk = 0;
    for (const f of fams) {
      const d0 = firstDay(f);
      if (!d0 || dayNum(date) - dayNum(d0) < 27) continue;
      retElig++;
      if (acts(f).some((a) => { const x = dayNum(a.day) - dayNum(d0); return x >= 21 && x <= 27; })) retOk++;
    }
    const babyFams = [...new Set(kids.filter((k) => k.zero && k.family_id).map((k) => k.family_id!))];
    const foodFams = babyFams.filter((f) => acts(f).some((a) => a.food) || kids.some((k) => k.family_id === f && foodKids.has(k.id))).length;
    const parts: FacMetrics["parts"] = {
      input: service ? [sent!, present!] : null,
      pickup: service ? [ontime!, sent!] : null,
      ing: service ? [g?.with_left ?? 0, g?.partial ?? 0] : null,
      login: [loggedIn, fams.length],
      wau: [weekly, fams.length],
      view: service ? [v?.viewed_families ?? 0, v?.sent_families ?? 0] : null,
      retain: [retOk, retElig],
      food: [foodFams, babyFams.length],
    };
    const kpi = Object.fromEntries(Object.entries(parts).map(([k, p]) => [k, p ? ratio(p[0], p[1]) : null])) as Kpis;
    return {
      kids: kids.length, families: fams.length, present, sent, ontime, loggedIn, weekly,
      viewedToday: v?.viewed_families ?? 0, sentFamilies: v?.sent_families ?? 0, lastSent: r?.last_sent ?? null,
      serviceDay: service, kpi, parts,
    };
  }
  return { facility, day, kidsOf: (fid: string) => kidsBy.get(fid)?.length ?? 0 };
}

/** 園児数で重みづけした平均（値が null の施設は除く） */
export function weighted(list: { v: number | null; w: number }[]): number | null {
  let s = 0, w = 0;
  for (const x of list) if (x.v != null && x.w > 0) { s += x.v * x.w; w += x.w; }
  return w > 0 ? s / w : null;
}
