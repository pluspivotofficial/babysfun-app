import "server-only";
import { io } from "next/cache";
import { addDays, pickDate, todayJST } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { loadFamily, pickKid } from "@/lib/parent/load";
import { loadMenuDays, loadMenuItems, loadRecords, type MenuDay, type ParentRecord } from "@/lib/parent/record";
import type { MenuItem } from "@/lib/domain/types";
import { TARGET, weekLow } from "@/lib/domain/nutrition";
import { loadFoods, loadHistory, loadTonight } from "@/lib/parent/b/data";
import type { FamilyCtx } from "@/lib/parent/load";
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

/**
 * おうちごはんのカード：今日の品目の記録の数（写真だけの行は数えない）・今夜の写真、
 * 直近7日でいちばん足りない栄養素（後半担当の loadHistory / weekLow を使う。記録のある日の平均で0.8未満）。
 */
export async function homeLogSummary(k: Kid, date: string) {
  const supabase = await createClient();
  const [{ data: logs }, foods] = await Promise.all([
    supabase.from("home_logs").select("slot,food_id,photo_path,photo_kind,created_at").eq("child_id", k.id).eq("date", date).order("created_at"),
    loadFoods(),
  ]);
  const today = logs ?? [];
  const count = today.filter((l) => l.food_id).length;
  const photo = (kind: string) => today.filter((l) => l.slot === "夕" && l.photo_kind === kind && l.photo_path).at(-1)?.photo_path as string | undefined;
  const before = photo("before"), after = photo("after");
  const paths = [before, after].filter((x): x is string => !!x);
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("home-photos").createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  }
  const tgt = TARGET[k.type === "baby" ? "baby" : "infant"];
  const low = weekLow(await loadHistory(k, date, 7, foods), tgt);
  return { count, before: before ? urls[before] ?? null : null, after: after ? urls[after] ?? null : null, low: low?.n ?? null };
}

/** 今夜の1品（/app/tonight と同じ選び方。後半担当の loadTonight）。選べないときは試作の固定の料理 */
export async function tonightFor(ctx: FamilyCtx, date: string, fallback: { name: string; time: string; reason: string }) {
  const t = await loadTonight(ctx, date);
  return t.pick ? { name: t.pick.dish.name, time: t.pick.dish.time, reason: t.pick.reason } : fallback;
}

/** 子どもの今日の残した食材（今夜の1品の理由に使う） */
export const leftByKid = (records: Record<string, ParentRecord | null>) =>
  Object.fromEntries(Object.entries(records).map(([id, r]) => [id, r?.left ?? []]));
