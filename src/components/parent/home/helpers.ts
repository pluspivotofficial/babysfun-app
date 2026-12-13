// 保護者アプリ（前半）の画面で共通に使う小さな処理。サーバー・クライアントどちらからも使える。
import CONTENT from "@/lib/content";
import { ageLabel } from "@/lib/domain/age";
import type { Child } from "@/lib/domain/types";
import { recordable } from "@/lib/parent/labels";

export type Kid = Child & { className: string };

/** 子どもの呼び名（call_name がなければ名前） */
export const callOf = (k: Pick<Child, "call_name" | "name">) => k.call_name || k.name.split(/\s+/).slice(-1)[0];

/** クエリ文字列（値が空のものは入れない） */
export function qs(params: Record<string, string | number | null | undefined>, prefix = "?") {
  const s = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
  return s ? prefix + s : "";
}

/** きょうだいの切り替えに渡す形。menuOnly=true で 3〜5歳に「・献立のみ」 */
export const kidTabs = (kids: Kid[], menuOnly = false) =>
  kids.map((c) => ({ name: c.name.split(/\s+/).slice(-1)[0], call: callOf(c), age: ageLabel(c) + (menuOnly && !recordable(c) ? "・献立のみ" : "") }));

/** おうちの離乳食の段階（なければ園の段階） */
export const homeStage = (k: Pick<Child, "home_stage" | "stage">) => k.home_stage ?? k.stage ?? "後期";

/** 食材チェックの一覧（アレルギーで除去中のものは na） */
export function foodGroups(k: Pick<Child, "allergies">) {
  const egg = k.allergies.includes("卵"), milk = k.allergies.includes("乳");
  const groups = CONTENT.FOOD_CHECK_GROUPS_noAllergy as { t: string; items: [string, string, string?][] }[];
  return groups.map((g) => ({
    t: g.t,
    items: g.items.map(([id, label]) => ({ id, label, na: (egg && (id === "e1" || id === "e2")) || (milk && (id === "e3" || id === "e4")) })),
  }));
}
export const foodTotal = (k: Pick<Child, "allergies">) => foodGroups(k).flatMap((g) => g.items).filter((x) => !x.na).length;

/** 時間帯（JST）：金曜12時以降→friday、10時前→morning、19時前→pickup、それ以外→night */
export type Slot = "morning" | "pickup" | "night" | "friday";
export function slotNow(now: Date = new Date()): Slot {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Tokyo", hour: "numeric", hour12: false, weekday: "short" }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
  const wd = parts.find((p) => p.type === "weekday")?.value;
  if (wd === "Fri" && h >= 12) return "friday";
  if (h < 10) return "morning";
  if (h < 19) return "pickup";
  return "night";
}

const PROTEIN_WORD: Record<string, string> = { 鶏: "鶏肉", 豚: "豚肉", 魚: "魚", 大豆製品: "大豆製品" };

/**
 * 今夜の1品（試作と同じ固定の料理）。理由の文は、今日の記録と献立から作る。
 * leftByKid：子どものidごとの、今日園で残した食材
 */
export function tonightInfo(kids: Kid[], leftByKid: Record<string, string[]>, protein: string | null | undefined) {
  const leftKids = kids.filter((c) => c.type === "infant" && (leftByKid[c.id] ?? []).includes("にんじん"));
  const first = leftKids.length ? `${leftKids.map(callOf).join("・")}が園でにんじんを残したので、細かく刻んでごはんに混ぜました。` : "園で食べた野菜をおうちでも。";
  const second = protein && protein !== "魚" ? `園の昼は${PROTEIN_WORD[protein] ?? protein}だったので、夜は魚に。` : "";
  return { name: "鮭とにんじんのまぜごはん", time: "15分", reason: first + second };
}

/** 作り置きバナーの説明文 */
export function planDesc(kids: Kid[]) {
  const others = kids.filter((c) => c.type !== "baby").map(callOf);
  const babies = kids.filter((c) => c.type === "baby").map(callOf);
  let d = "";
  if (others.length) d += others.join("・") + "の取り分け";
  if (babies.length) d += (d ? "と、" : "") + babies.join("・") + "の離乳食";
  const al = [...new Set(kids.flatMap((k) => k.allergies))];
  return d + (al.length ? `（${al.join("・")}なし）` : "") + "まで、1回の調理で。来週の園ごはんと被らない作り置きです。";
}

/**
 * 試作のサンプル（おすすめレシピ・給食室のコメント・話しかけ）は日付ではなく献立で引く。
 * その日の幼児の昼食が試作の KONDATE のどの日と同じかを返す（なければ null）。
 */
export function protoDayFor(lunchNames: string[]): string | null {
  if (!lunchNames.length) return null;
  const K = CONTENT.KONDATE as { d: string; lunch: string[] }[];
  const hit = K.find((k) => k.lunch.length === lunchNames.length && k.lunch.every((n, i) => n === lunchNames[i]));
  return hit?.d ?? null;
}

/** 写真を見ながら話すきっかけ。試作の文は 11/10 の献立のものなので、同じ献立の日だけ使う */
export function talkFor(type: Child["type"], mainDish: string | undefined, protoDay: string | null) {
  if (protoDay === "2026-11-10") return (CONTENT.TALK as Record<string, string>)[type];
  if (!mainDish) return "「今日の給食、なにがおいしかった？」と話しかけながら写真を見てみよう";
  return type === "baby" ? `「${mainDish}、どんな味だった？」と話しかけながら写真を見てみよう` : `「${mainDish}には、なにが入っていたかな？」と話しかけながら写真を見てみよう`;
}

/** 量のレベル（メーター）：おかわり・完食・ほぼ完食・完飲＝3、半分＝2、少し＝1、食べず＝0 */
export const lv = (a: string | null | undefined) => (a ? (CONTENT.LV as Record<string, number>)[a] ?? 0 : 0);
