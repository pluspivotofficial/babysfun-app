import "server-only";
import { io } from "next/cache";
import CONTENT from "@/lib/content";
import { addDays, pickDate, todayJST } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { loadFamily, pickKid } from "@/lib/parent/load";
import { loadMenuDays, loadMenuItems, loadRecords, type MenuDay, type ParentRecord } from "@/lib/parent/record";
import type { MenuItem, Publication } from "@/lib/domain/types";
import type { Kid } from "./helpers";

export type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** 画面に共通の読み込み：家族・日付（?date=、既定は今日 JST）・その日の献立と配信済みの記録 */
export async function loadDay(searchParams: SP) {
  await io();
  const sp = await searchParams;
  const ctx = await loadFamily();
  const date = pickDate(sp.date);
  /** ?date= を指定したときだけ、リンクに引き継ぐ */
  const dateQ = one(sp.date) && date !== todayJST() ? `date=${date}` : "";
  const fac = ctx.family.facility_id;
  const [items, days] = await Promise.all([loadMenuItems(fac, date), loadMenuDays(fac, date, addDays(date, 21))]);
  const records = await loadRecords(ctx.children, date, items);
  const day = days.find((d) => d.date === date);
  return { sp, ctx, date, dateQ, items, day, days, records, one };
}

export type DayData = Awaited<ReturnType<typeof loadDay>>;

/** 子どもの選択（?kid=）。-1 は家族全員（today のみ） */
export function kidIndex(sp: Record<string, string | string[] | undefined>, kids: Kid[], allowFamily = false) {
  const raw = one(sp.kid);
  if (allowFamily && raw === "-1" && kids.length > 1) return -1;
  return pickKid(kids, raw).index;
}

/** 次に給食がある日（夜の枠の「明日の給食」） */
export async function nextMenuDay(facilityId: string, days: MenuDay[], date: string): Promise<{ date: string | null; items: MenuItem[] }> {
  const next = days.find((d) => d.date > date)?.date ?? null;
  return { date: next, items: next ? await loadMenuItems(facilityId, next) : [] };
}

/** 食材チェックの集計（ホームのカード用） */
export async function foodCheckSummary(childId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("food_checks").select("food_key,label,tried_on,reaction,picked,updated_at").eq("child_id", childId)
    .order("tried_on", { ascending: false }).order("updated_at", { ascending: false });
  const rows = data ?? [];
  const last = rows[0];
  return { picked: rows.filter((r) => r.picked).length, last: last ? { label: last.label as string, date: last.tried_on as string, reaction: last.reaction as string | null } : null };
}

type Nut = { kcal: number; p: number; ca: number; fe: number };
const NUT_KEYS = ["kcal", "p", "ca", "fe"] as const;
const zero = (): Nut => ({ kcal: 0, p: 0, ca: 0, fe: 0 });

/**
 * おうちごはんのカード：今日の記録の数・夜ごはんの写真、直近7日の栄養でいちばん足りない栄養素（§4.4）。
 * 「少なめ」は、7日のうち4日以上におうちの記録があるときだけ出す（記録が少ないと、ほぼ必ず少なめになるため）。
 */
export async function homeLogSummary(k: Kid, date: string) {
  const supabase = await createClient();
  const from = addDays(date, -6);
  const [{ data: logs }, { data: pubs }] = await Promise.all([
    supabase.from("home_logs").select("date,slot,food_id,amount,photo_path,photo_kind,created_at").eq("child_id", k.id).gte("date", from).lte("date", date).order("created_at"),
    supabase.from("meal_record_publications").select("child_id,date,payload,sent_at").eq("child_id", k.id).gte("date", from).lte("date", date),
  ]);
  const today = (logs ?? []).filter((l) => l.date === date);
  const count = today.filter((l) => l.food_id).length;
  const photo = (kind: string) => today.filter((l) => l.slot === "夕" && l.photo_kind === kind && l.photo_path).at(-1)?.photo_path as string | undefined;
  const paths = [photo("before"), photo("after")].filter((x): x is string => !!x);
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("home-photos").createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  }
  const before = photo("before"), after = photo("after");

  // 栄養（試作 shared.js の homeNut / enNut と同じ計算）
  const FOODS = CONTENT.FOODS_per_portion as ({ id: string } & Nut)[];
  const scale = k.type === "baby" ? (CONTENT.PORTION_SCALE as Record<string, number>)[k.stage ?? "完了期"] ?? 1 : 1;
  const sum = zero();
  const homeDays = new Set<string>();
  for (const l of logs ?? []) {
    const f = FOODS.find((x) => x.id === l.food_id);
    if (!f) continue;
    homeDays.add(l.date);
    const s = (Number(l.amount) || 0) * (f.id === "formula" ? 1 : scale);
    for (const n of NUT_KEYS) sum[n] += f[n] * s;
  }
  const full = (CONTENT.EN_FULL as Record<string, Nut>)[k.type === "baby" ? "baby" : "infant"];
  const ratio = CONTENT.RATIO as Record<string, number>;
  const formula = FOODS.find((x) => x.id === "formula");
  for (const p of (pubs ?? []) as Publication[]) {
    const vals: number[] = [];
    for (const meal of ["lunch", "snack"] as const) for (const v of Object.values(p.payload?.meals?.[meal] ?? {})) if (v?.a && ratio[v.a] != null) vals.push(ratio[v.a]);
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    for (const n of NUT_KEYS) sum[n] += full[n] * avg;
    const ml = (p.payload?.milk ?? []).reduce((a, x) => a + (Number(x.ml) || 0), 0);
    if (ml && formula) for (const n of NUT_KEYS) sum[n] += formula[n] * (ml / 150);
  }
  const tgt = (CONTENT.TARGET as Record<string, Nut>)[k.type === "baby" ? "baby" : "infant"];
  const names = Object.fromEntries((CONTENT.NUTS as { k: string; n: string }[]).map((x) => [x.k, x.n]));
  const lowest = NUT_KEYS.map((n) => ({ n, r: sum[n] / 7 / tgt[n] })).sort((a, b) => a.r - b.r)[0];
  const low = homeDays.size >= 4 && lowest.r < 0.8 ? names[lowest.n] : null;
  return { count, before: before ? urls[before] ?? null : null, after: after ? urls[after] ?? null : null, low };
}

/** 子どもの今日の残した食材（今夜の1品の理由に使う） */
export const leftByKid = (records: Record<string, ParentRecord | null>) =>
  Object.fromEntries(Object.entries(records).map(([id, r]) => [id, r?.left ?? []]));
