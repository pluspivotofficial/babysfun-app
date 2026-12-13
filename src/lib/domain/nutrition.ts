// 栄養の計算（試作 shared.js の NUTS / TARGET / FOODS / EN_FULL / RATIO / portionScale / foodOK / homeNut / enNut / history）
// docs/spec/parent.md §4.4・§4.5。ここは純粋関数だけにする（DB・React に依存しない。node でテストできる）。
// 本番の違い：過去の日をサンプル値で埋めない。記録のない日は「記録なし」として扱い、平均は記録のある日だけで出す。

export type NutKey = "kcal" | "p" | "ca" | "fe";
export type Nut = Record<NutKey, number>;
export type StageName = "初期" | "中期" | "後期" | "完了期";

export const NUTS: { k: NutKey; n: string; u: string }[] = [
  { k: "kcal", n: "エネルギー", u: "kcal" },
  { k: "p", n: "たんぱく質", u: "g" },
  { k: "ca", n: "カルシウム", u: "mg" },
  { k: "fe", n: "鉄", u: "mg" },
];
export const NUT_KEYS: NutKey[] = NUTS.map((x) => x.k);

/** 1日の目安。toddler（3〜5歳）は目安がないので栄養の画面に出さない */
export const TARGET: Record<"infant" | "baby", Nut> = {
  infant: { kcal: 925, p: 20, ca: 425, fe: 4.5 },
  baby: { kcal: 650, p: 20, ca: 250, fe: 4.75 },
};
/** 園の昼食とおやつを全部食べたときの1日分（Ca・鉄は給与栄養目標からの概算） */
export const EN_FULL: Record<"infant" | "baby", Nut> = {
  infant: { kcal: 406, p: 16.4, ca: 225, fe: 2.3 },
  baby: { kcal: 180, p: 7, ca: 80, fe: 1.0 },
};
export const RATIO: Record<string, number> = { おかわり: 1.1, 完食: 1, ほぼ完食: 0.9, 半分: 0.5, 少し: 0.25, 食べず: 0 };
export const AMT: [string, number][] = [["全部", 1], ["半分", 0.5], ["少し", 0.25]];
export const STAGE_ORDER: StageName[] = ["初期", "中期", "後期", "完了期"];
export const PORTION_SCALE: Record<StageName, number> = { 初期: 0.3, 中期: 0.5, 後期: 0.7, 完了期: 0.85 };

/** 食品表 [id, 名前, 区分, 1食分g, 100gあたり kcal, たんぱく質g, Ca mg, 鉄 mg, アレルゲン（・区切り）, 赤黄緑, 離乳食で出せる段階] */
export const FOOD_RAW: [string, string, string, number, number, number, number, number, string, string, StageName][] = [
  ["rice", "ごはん", "主食", 80, 156, 2.5, 3, 0.1, "", "黄", "完了期"],
  ["kayu", "おかゆ", "主食", 80, 65, 1.1, 1, 0, "", "黄", "初期"],
  ["bread", "食パン", "主食", 30, 248, 8.9, 22, 0.5, "小麦", "黄", "後期"],
  ["udon", "うどん", "主食", 80, 95, 2.6, 6, 0.2, "小麦", "黄", "中期"],
  ["natto", "納豆", "主菜", 20, 190, 16.5, 90, 3.3, "大豆", "赤", "後期"],
  ["tofu", "豆腐", "主菜", 40, 73, 7, 93, 1.5, "大豆", "赤", "初期"],
  ["egg", "卵", "主菜", 30, 142, 12.2, 46, 1.5, "卵", "赤", "中期"],
  ["chicken", "鶏肉", "主菜", 30, 190, 16.6, 5, 0.6, "鶏肉", "赤", "中期"],
  ["pork", "豚肉", "主菜", 30, 171, 20.5, 4, 0.7, "豚肉", "赤", "後期"],
  ["salmon", "鮭", "主菜", 30, 124, 22.3, 14, 0.5, "さけ", "赤", "中期"],
  ["shirasu", "しらす", "主菜", 10, 113, 24.5, 280, 0.4, "", "赤", "中期"],
  ["milk", "牛乳", "乳製品", 100, 61, 3.3, 110, 0.02, "乳", "赤", "完了期"],
  ["yogurt", "ヨーグルト", "乳製品", 70, 56, 3.6, 120, 0, "乳", "赤", "中期"],
  ["cheese", "チーズ", "乳製品", 15, 313, 22.7, 630, 0.3, "乳", "赤", "後期"],
  ["formula", "ミルク（育児用）", "乳製品", 150, 66, 1.5, 49, 0.78, "乳", "赤", "初期"],
  ["carrot", "にんじん", "副菜", 20, 35, 0.7, 28, 0.2, "", "緑", "初期"],
  ["spinach", "ほうれん草", "副菜", 20, 23, 2.6, 69, 0.9, "", "緑", "初期"],
  ["komatsuna", "小松菜", "副菜", 20, 14, 1.6, 150, 2.1, "", "緑", "中期"],
  ["broccoli", "ブロッコリー", "副菜", 20, 30, 3.9, 41, 0.9, "", "緑", "中期"],
  ["pumpkin", "かぼちゃ", "副菜", 30, 80, 1.6, 14, 0.5, "", "緑", "初期"],
  ["tomato", "トマト", "副菜", 20, 20, 0.7, 7, 0.2, "", "緑", "初期"],
  ["banana", "バナナ", "果物", 50, 93, 1.1, 6, 0.3, "バナナ", "緑", "初期"],
  ["apple", "りんご", "果物", 40, 53, 0.1, 3, 0.1, "りんご", "緑", "初期"],
  ["mikan", "みかん", "果物", 50, 49, 0.7, 21, 0.2, "オレンジ", "緑", "中期"],
  ["misosoup", "みそ汁（豆腐・わかめ）", "汁物", 100, 27, 2.0, 20, 0.4, "大豆", "緑", "後期"],
];

/** 1食分の栄養を持つ食材 */
export interface Food { id: string; n: string; cat: string; g: number; grp: string; stage: StageName; al: string[]; kcal: number; p: number; ca: number; fe: number }

export const FOODS: Food[] = FOOD_RAW.map(([id, n, cat, g, kcal, p, ca, fe, al, grp, stage]) => ({
  id, n, cat, g, grp, stage, al: al ? al.split("・") : [],
  kcal: (kcal * g) / 100, p: (p * g) / 100, ca: (ca * g) / 100, fe: (fe * g) / 100,
}));

/** foods テーブルの行 → Food（DB には1食分の値が入っている） */
export function foodFromRow(r: {
  id: string; name: string; category: string; portion_g: number | string; kcal: number | string; protein_g: number | string;
  calcium_mg: number | string; iron_mg: number | string; allergens: string[] | null; color_group: string | null; min_stage: string | null;
}): Food {
  return {
    id: r.id, n: r.name, cat: r.category, g: Number(r.portion_g), grp: r.color_group ?? "", stage: (r.min_stage ?? "完了期") as StageName,
    al: r.allergens ?? [], kcal: Number(r.kcal), p: Number(r.protein_g), ca: Number(r.calcium_mg), fe: Number(r.iron_mg),
  };
}

/** 栄養計算に使う子どもの情報。stage は園で出している段階（children.stage）を優先する（§1.1 bfKid） */
export interface NutChild { type: "baby" | "infant" | "toddler"; stage?: string | null; allergies: string[] }

export const zero = (): Nut => ({ kcal: 0, p: 0, ca: 0, fe: 0 });
export function addN(a: Nut, b: Partial<Nut>, r = 1): Nut {
  for (const k of NUT_KEYS) a[k] += (b[k] ?? 0) * r;
  return a;
}
const stageIdx = (s: string | null | undefined) => {
  const i = STAGE_ORDER.indexOf((s ?? "完了期") as StageName);
  return i < 0 ? STAGE_ORDER.length - 1 : i;
};
export const targetFor = (c: Pick<NutChild, "type">): Nut | null => (c.type === "toddler" ? null : TARGET[c.type]);

/** 量の倍率：baby は段階で（初期0.3／中期0.5／後期0.7／完了期0.85）、ほかは1 */
export function portionScale(c: Pick<NutChild, "type" | "stage">): number {
  if (c.type !== "baby") return 1;
  return PORTION_SCALE[(c.stage ?? "完了期") as StageName] ?? PORTION_SCALE.完了期;
}

/** その子が食べられる食材か：アレルゲンがどれも子のアレルギーに入っていない、かつ baby なら段階が届いている */
export function foodOK(c: NutChild, f: Pick<Food, "al" | "stage">): boolean {
  if (f.al.some((a) => c.allergies.includes(a))) return false;
  return c.type !== "baby" || stageIdx(f.stage) <= stageIdx(c.stage);
}
/** 選べない理由（画面の表示用） */
export function foodNGReason(c: NutChild, f: Pick<Food, "al" | "stage">): string | null {
  const al = f.al.filter((a) => c.allergies.includes(a));
  if (al.length) return `${al.join("・")} 除去中`;
  if (c.type === "baby" && stageIdx(f.stage) > stageIdx(c.stage)) return `${f.stage}から`;
  return null;
}

export interface HomeLogLite { food_id: string | null; amount: number }

/** おうちの栄養：1件 = 1食分 × 量 × 倍率（育児用ミルクは倍率をかけない） */
export function homeNut(c: NutChild, logs: HomeLogLite[], foods: Food[] = FOODS): Nut {
  const sc = portionScale(c), out = zero();
  for (const l of logs) {
    const f = l.food_id ? foods.find((x) => x.id === l.food_id) : undefined;
    if (f) addN(out, f, Number(l.amount) * (f.id === "formula" ? 1 : sc));
  }
  return out;
}

export interface PubLite {
  meals: Record<string, Record<string, { a?: string | null } | undefined> | undefined>;
  milk?: { slot?: string; ml: number }[];
}

/**
 * 園の栄養：配信済み（欠席でない）記録だけ。なければ null。
 * dishKeys：その日その子に出した料理のキー（dishesFor）。省略したら記録に入っている料理を使う。
 */
export function enNut(c: NutChild, pub: PubLite | null | undefined, dishKeys?: { lunch: string[]; snack: string[] }, foods: Food[] = FOODS): Nut | null {
  if (!pub || c.type === "toddler") return null;
  const out = zero();
  const vals: number[] = [];
  for (const m of ["lunch", "snack"] as const) {
    const rec = pub.meals?.[m] ?? {};
    const keys = dishKeys ? dishKeys[m] : Object.keys(rec);
    for (const key of keys) {
      const a = rec[key]?.a;
      if (a && a in RATIO) vals.push(RATIO[a]);
    }
  }
  if (vals.length) addN(out, EN_FULL[c.type], vals.reduce((s, v) => s + v, 0) / vals.length);
  const ml = (pub.milk ?? []).reduce((s, x) => s + (Number(x.ml) || 0), 0);
  const formula = foods.find((f) => f.id === "formula");
  if (ml && formula) addN(out, formula, ml / 150);
  return out;
}

// ---- 日付（YYYY-MM-DD の文字列だけで計算する） ----
function shift(d: string, n: number): string {
  const x = new Date(d + "T00:00:00Z");
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
}
const mdLabel = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export interface DayNut {
  date: string; label: string;
  en: Nut | null;          // 園（配信がなければ null）
  home: Nut;               // おうち
  logs: number;            // おうちの品目の記録の数
  recorded: boolean;       // 園かおうちの記録がある日
}

/**
 * 日ごとのデータ（end から days 日さかのぼる。古い順）。記録のない日はサンプルを作らず recorded:false・0 にする。
 * pubs / logs / dishKeys は日付 → その日のデータ。
 */
export function history(
  c: NutChild, end: string, days: number,
  data: { pubs: Map<string, PubLite>; logs: Map<string, HomeLogLite[]>; dishKeys?: Map<string, { lunch: string[]; snack: string[] }> },
  foods: Food[] = FOODS,
): DayNut[] {
  const out: DayNut[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = shift(end, -i);
    const logs = (data.logs.get(date) ?? []).filter((l) => l.food_id);
    const en = enNut(c, data.pubs.get(date), data.dishKeys?.get(date), foods);
    out.push({ date, label: mdLabel(date), en, home: homeNut(c, logs, foods), logs: logs.length, recorded: en != null || logs.length > 0 });
  }
  return out;
}

export interface NutSummary {
  days: number;            // 期間の日数
  recordedDays: number;    // 記録のある日数（平均の分母）
  avg: Nut;                // 記録のある日の平均（園＋おうち）
  ratio: Nut;              // 平均 / 目安
  enShare: Nut;            // Σ園 / Σ(園＋おうち)（合計0なら0）
  low: { k: NutKey; r: number } | null; // いちばん足りていない栄養素（記録がなければ null）
}

/** 期間のまとめ。平均は記録のある日だけで出す（記録が1日もなければ avg=0・low=null） */
export function summarize(h: DayNut[], target: Nut): NutSummary {
  const rec = h.filter((d) => d.recorded);
  const tot = zero(), en = zero();
  for (const d of rec) { addN(tot, d.home); if (d.en) { addN(tot, d.en); addN(en, d.en); } }
  const n = rec.length;
  const avg = zero(), ratio = zero(), enShare = zero();
  for (const k of NUT_KEYS) {
    avg[k] = n ? tot[k] / n : 0;
    ratio[k] = n ? avg[k] / target[k] : 0;
    enShare[k] = tot[k] ? en[k] / tot[k] : 0;
  }
  const low = n ? NUT_KEYS.map((k) => ({ k, r: ratio[k] })).sort((a, b) => a.r - b.r)[0] : null;
  return { days: h.length, recordedDays: n, avg, ratio, enShare, low };
}

/** ホームの「この1週間は○○が少なめです」：直近7日の記録のある日の平均で、いちばん低い割合が0.8未満なら、その栄養素 */
export function weekLow(h: DayNut[], target: Nut): { k: NutKey; n: string; r: number } | null {
  const s = summarize(h, target);
  if (!s.low || s.low.r >= 0.8) return null;
  return { ...s.low, n: NUTS.find((x) => x.k === s.low!.k)!.n };
}

// ---- 状態の分け方（§4.5） ----
export interface NutStatus { label: string; color: string; icon: string; level: "ok" | "warn" | "low" }
export function nutStatus(r: number): NutStatus {
  if (r >= 0.9) return { label: "足りています", color: "#2E6B14", icon: "✓", level: "ok" };
  if (r >= 0.7) return { label: "やや少なめ", color: "#9A4A00", icon: "!", level: "warn" };
  return { label: "少なめ", color: "#B3261E", icon: "!", level: "low" };
}

/** 献立の栄養のラベル（kcal・たんぱく質・脂質・塩分。toddler は（）内のしきい値） */
export function nutLabels(n: { kcal: number; p: number; fat: number; salt: number }, type: "baby" | "infant" | "toddler"): { t: string; warm: boolean }[] {
  const big = type === "toddler";
  const out: { t: string; warm: boolean }[] = [];
  if (n.p >= (big ? 19 : 16)) out.push({ t: "たんぱく質しっかり", warm: false });
  if (n.salt <= (big ? 1.7 : 1.5)) out.push({ t: "塩分ひかえめ", warm: false });
  else if (n.salt >= (big ? 2.3 : 2.0)) out.push({ t: "塩分やや多め", warm: true });
  if (n.kcal >= (big ? 550 : 470)) out.push({ t: "エネルギー多め", warm: true });
  if (n.fat >= (big ? 16 : 13)) out.push({ t: "脂質やや多め", warm: true });
  return out;
}

/** 栄養素の説明（栄養士からのひとこと） */
export const NUT_TIPS: Record<NutKey, string> = {
  fe: "鉄は、赤身の魚や肉、納豆、小松菜に多く含まれます。ビタミンCの多い果物や野菜と一緒にとると吸収されやすくなります。",
  ca: "カルシウムは、乳製品、しらす、豆腐、小松菜に多く含まれます。",
  p: "たんぱく質は、魚・肉・卵・大豆製品・乳製品に多く含まれます。朝ごはんに1品足すと補いやすくなります。",
  kcal: "エネルギーが少なめの日が続くときは、主食の量や、おやつにおにぎり・いもを足すと補いやすくなります。",
};

/** その栄養素が多い、食べられる食材（育児用ミルク以外）を多い順に n 個 */
export function richFoods(c: NutChild, k: NutKey, n = 3, foods: Food[] = FOODS): Food[] {
  return foods.filter((f) => foodOK(c, f) && f.id !== "formula").sort((a, b) => b[k] - a[k]).slice(0, n);
}
