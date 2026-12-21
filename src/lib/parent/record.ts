import "server-only";
import { createClient } from "@/lib/supabase/server";
import { addDays, timeOf } from "@/lib/dates";
import { dishesFor, expandItems } from "@/lib/domain/menu";
import { foodsOnly } from "@/lib/domain/ingredients";
import { LEVEL, type MealId } from "@/lib/domain/constants";
import type { Child, MenuItem, MilkEntry, Publication, ResolvedDish } from "@/lib/domain/types";

// 園から配信された記録（meal_record_publications）を保護者の画面用に読む共通処理。
// 保護者は RLS で「自分の家族の子の、配信済みスナップショット」だけを読める。下書き（meal_records）は見えない。

/** 献立Labo の日ごとの補足（menu_days） */
export interface MenuDay {
  date: string; protein: string | null; method: string | null; red: string | null; yellow: string | null; green: string | null;
  nutrition: { nut?: NutTable; nutEgg?: NutTable; nutMilk?: NutTable } | null;
}
/** {エネルギー|たんぱく質|脂質|塩分: [乳児, 幼児]} */
export type NutTable = Record<string, [number, number]>;

/** 料理ごとの、配信された量など（試作 parentRecord の meals[] と同じ形） */
export interface ParentDish extends ResolvedDish { a: string | null; left: string[]; reason: string }
/** 一覧表示用の1行（試作 todayRecord の rows：[料理名, 量, 残した食材[], 理由]） */
export interface RecordRow { name: string; dish: string; ing: string[]; amount: string; left: string[]; reason: string }

export interface ParentRecord {
  childId: string;
  date: string;
  sentAt: string;
  /** 「HH:MM」（JST） */
  sentTime: string;
  meals: Record<MealId, ParentDish[]>;
  milk: MilkEntry[];
  milkTotal: number;
  /** 保育士のひとこと（空なら「（今日のひとことはありません）」） */
  note: string;
  comment: string;
  /** 園が「保護者に表示する」にした写真の署名付きURL（1時間） */
  photoUrl: string | null;
  rows: RecordRow[];
  /** 全部の行の残した食材（重複なし） */
  left: string[];
  /** 残しがなく、全部の行の量のレベルが3以上 */
  allEaten: boolean;
}

const MILK_DIST = "牛乳（配布）";

export const level = (a: string | null | undefined) => (a ? LEVEL[a] ?? 0 : 0);

/** 献立（menu_items）を期間で読む。乳児の昼食・おやつ・牛乳は expandItems で作る */
export async function loadMenuItems(facilityId: string, from: string, to: string = from): Promise<MenuItem[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("menu_items").select("*").eq("facility_id", facilityId).gte("served_on", from).lte("served_on", to)
    .order("served_on").order("sort");
  return expandItems((data ?? []) as MenuItem[]);
}

/**
 * 献立がある日を期間で読む（日付の昇順）。
 * 日付は献立そのもの（menu_items）から拾い、日ごとの補足（menu_days）があれば重ねる。
 * 管理画面の献立の取り込みは menu_days を書かないので、menu_items だけの日も「献立がある日」として扱う。
 */
export async function loadMenuDays(facilityId: string, from: string, to: string): Promise<MenuDay[]> {
  const supabase = await createClient();
  const [{ data: extra }, { data: dates }] = await Promise.all([
    supabase.from("menu_days").select("date,protein,method,red,yellow,green,nutrition").eq("facility_id", facilityId)
      .gte("date", from).lte("date", to).order("date"),
    // 園・日ごとに1行にまとめた一覧（保護者は自分の園の分だけ読める）
    supabase.from("admin_menu_days").select("served_on").eq("facility_id", facilityId).gte("served_on", from).lte("served_on", to).order("served_on"),
  ]);
  const byDate = new Map<string, MenuDay>();
  for (const r of (dates ?? []) as { served_on: string }[]) {
    byDate.set(r.served_on, { date: r.served_on, protein: null, method: null, red: null, yellow: null, green: null, nutrition: null });
  }
  for (const d of (extra ?? []) as MenuDay[]) byDate.set(d.date, d);
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** 献立がある日の一覧（前後の日への移動用） */
export async function loadMenuDates(facilityId: string, from: string, to: string): Promise<string[]> {
  return (await loadMenuDays(facilityId, from, to)).map((d) => d.date);
}

/** 配信されたスナップショットを、子どもの献立（dishesFor）と合わせて保護者の表示用にする */
export function toParentRecord(child: Pick<Child, "id" | "type" | "stage" | "allergies">, pub: Publication, items: MenuItem[], photoUrl: string | null): ParentRecord {
  const p = pub.payload ?? ({} as Publication["payload"]);
  const dayItems = items.filter((i) => i.served_on === pub.date);
  const meals = {} as Record<MealId, ParentDish[]>;
  for (const meal of ["lunch", "snack"] as MealId[]) {
    const snap = p.meals?.[meal] ?? {};
    const ds = dishesFor(child, dayItems, meal);
    const out: ParentDish[] = ds.map((d) => ({ ...d, a: snap[d.key]?.a ?? null, left: foodsOnly(snap[d.key]?.left ?? []), reason: snap[d.key]?.reason ?? "" }));
    // 献立が差し替わって、配信内容にしかない料理も落とさない（以前に自動で足していた「牛乳（配布）」は出さない）
    for (const [key, v] of Object.entries(snap)) {
      if (meal === "lunch" && (key === MILK_DIST || key.startsWith("牛乳"))) continue;
      if (!ds.some((d) => d.key === key) && v?.a) out.push({ key, name: key, ing: [], first: false, main: false, sub: null, a: v.a, left: foodsOnly(v.left ?? []), reason: v.reason ?? "" });
    }
    meals[meal] = out;
  }
  const rows: RecordRow[] = [];
  const show = (a: string) => (a === "おかわり" ? "完食（おかわり）" : a);
  for (const d of meals.lunch) if (d.a) rows.push({ name: d.name, dish: d.name, ing: d.ing, amount: show(d.a), left: d.left, reason: d.reason });
  for (const d of meals.snack) if (d.a) rows.push({ name: "おやつ：" + d.name, dish: d.name, ing: d.ing, amount: show(d.a), left: d.left, reason: d.reason });
  const milk = Array.isArray(p.milk) ? p.milk : [];
  const milkTotal = milk.reduce((a, x) => a + (Number(x.ml) || 0), 0);
  if (milkTotal) rows.push({ name: `ミルク 合計${milkTotal}ml`, dish: "ミルク", ing: [], amount: "完飲", left: [], reason: "" });
  const left = [...new Set(rows.flatMap((r) => r.left))];
  return {
    childId: pub.child_id, date: pub.date, sentAt: pub.sent_at, sentTime: timeOf(pub.sent_at), meals, milk, milkTotal,
    comment: p.comment ?? "", note: p.comment || "（今日のひとことはありません）",
    photoUrl, rows, left, allEaten: !left.length && rows.length > 0 && rows.every((r) => level(r.amount) >= 3),
  };
}

/**
 * その日の配信済みの記録を子どもごとに読む（3〜5歳は記録しないので常に null）。
 * items はその日を含む献立（loadMenuItems の結果）。配信前・欠席の子は null。
 */
export async function loadRecords(children: Child[], date: string, items: MenuItem[]): Promise<Record<string, ParentRecord | null>> {
  const out: Record<string, ParentRecord | null> = {};
  const ids = children.filter((c) => c.type !== "toddler").map((c) => c.id);
  for (const c of children) out[c.id] = null;
  if (!ids.length) return out;
  const supabase = await createClient();
  const { data } = await supabase.from("meal_record_publications").select("child_id,date,payload,sent_at").in("child_id", ids).eq("date", date);
  const pubs = (data ?? []) as Publication[];
  const paths = pubs.map((p) => (p.payload?.photoShow ? p.payload.photoPath : null)).filter((x): x is string => !!x);
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data: signed } = await supabase.storage.from("meal-photos").createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls[s.path] = s.signedUrl;
  }
  for (const p of pubs) {
    const c = children.find((x) => x.id === p.child_id);
    if (!c) continue;
    const path = p.payload?.photoShow ? p.payload.photoPath : null;
    out[c.id] = toParentRecord(c, p, items, path ? urls[path] ?? null : null);
  }
  return out;
}

/** 1人・1日の記録（daily 画面など） */
export async function loadRecord(child: Child, date: string, items: MenuItem[]): Promise<ParentRecord | null> {
  return (await loadRecords([child], date, items))[child.id];
}

export interface IngredientHistory { rows: { date: string; dish: string; amount: string }[]; sum: string }

/**
 * 「いつもは？」：直近4週（その日を含む）に、その食材が入った料理が出た日と、その子の量。
 * 配信済みの記録だけを使う。記録のない食材は返さない。
 */
export async function loadIngredientHistory(child: Child, facilityId: string, date: string, foods: string[]): Promise<Record<string, IngredientHistory>> {
  if (!foods.length) return {};
  const from = addDays(date, -27);
  const supabase = await createClient();
  const [items, { data }] = await Promise.all([
    loadMenuItems(facilityId, from, date),
    supabase.from("meal_record_publications").select("child_id,date,payload,sent_at").eq("child_id", child.id).gte("date", from).lte("date", date).order("date"),
  ]);
  const out: Record<string, IngredientHistory> = {};
  for (const food of foods) {
    const rows: IngredientHistory["rows"] = [];
    for (const p of (data ?? []) as Publication[]) {
      const rec = toParentRecord(child, p, items, null);
      for (const d of [...rec.meals.lunch, ...rec.meals.snack]) {
        if (!d.a || !d.ing.includes(food)) continue;
        rows.push({ date: p.date, dish: d.name, amount: d.left.includes(food) ? "残し" : d.a === "おかわり" ? "完食" : d.a });
      }
    }
    if (!rows.length) continue;
    const leftN = rows.filter((r) => r.amount === "残し").length;
    out[food] = { rows, sum: `直近4週で${rows.length}回出て、${leftN ? `${leftN}回残しました。` : "残したことはありません。"}` };
  }
  return out;
}

/** その日の、子どもの区分に合った栄養（献立Labo の昼食合計）。卵→nutEgg、乳→nutMilk、toddler は幼児列 */
export function nutFor(day: MenuDay | undefined, k: Pick<Child, "type" | "allergies">) {
  const n = day?.nutrition;
  const src = (k.allergies.includes("卵") ? n?.nutEgg : k.allergies.includes("乳") ? n?.nutMilk : n?.nut) ?? n?.nut;
  if (!src) return null;
  const i = k.type === "toddler" ? 1 : 0;
  const v = (key: string) => (src[key] ? Number(src[key][i]) : null);
  const f1 = (x: number | null) => (x == null ? "—" : x.toFixed(1));
  return { kcal: v("エネルギー") == null ? "—" : String(v("エネルギー")), p: f1(v("たんぱく質")), f: f1(v("脂質")), s: f1(v("塩分")) };
}
