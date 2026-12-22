// AI 写真解析：プロンプトの組み立てと出力の正規化（docs/spec/staff.md §3）
import { AMOUNTS } from "@/lib/domain/constants";
import type { ResolvedDish } from "@/lib/domain/types";
import type { AiResult } from "./types";

export const AI_MODELS = ["claude-haiku-5-5", "claude-sonnet-5-5"] as const;
export const DEFAULT_AI_MODEL = "claude-haiku-5-5";
/** 設定値を既知のモデルに丸める（未知の値は Haiku） */
export function pickModel(v: unknown): string {
  return typeof v === "string" && (AI_MODELS as readonly string[]).includes(v) ? v : DEFAULT_AI_MODEL;
}

/** 写真から推定できる量（おかわりは写真では判断できないので除く） */
export const PHOTO_AMOUNTS = ["完食", "ほぼ完食", "半分", "少し", "食べず"] as const;

export interface PromptInput {
  /** 配膳見本：この子用（除去食など）／クラス共通／なし */
  sample: "kid" | "class" | null;
  ageLabel: string;
  type: "baby" | "infant" | "toddler";
  stage: string | null;
  allergies: string[];
  mealName: string;
  dishes: ResolvedDish[];
}

/** 画像の前に置くラベル（どの写真が何かを取り違えないように） */
export const SAMPLE_LABEL = { kid: "【写真A：この子の配膳見本（除去食など、この子に出したもの）】", class: "【写真A：配膳見本（クラス共通。この子の献立と違う料理があれば、下の献立を優先）】" } as const;
export const AFTER_LABEL = "【写真B：この子が食べ終わったあとのトレー】";

export function buildPrompt(p: PromptInput): string {
  const kind = p.type === "baby" ? `離乳食 ${p.stage ?? ""}`.trim() : "幼児食";
  const al = p.allergies.length ? `アレルギー除去：${p.allergies.join("・")}` : "アレルギー除去：なし";
  const dishLines = p.dishes
    .map((d, i) => `${i + 1}. ${d.name}（食材：${d.ing.length ? d.ing.join("・") : "なし"}）${d.sub ? `※${d.sub.al}除去のため「${d.sub.to}」に差し替え` : ""}`)
    .join("\n");
  return [
    "あなたは保育園の給食の喫食記録を手伝うアシスタントです。",
    p.sample
      ? "写真Aは配膳したときの状態、写真Bは食べ終わったあとのトレーです。料理ごとに、写真Aと比べてどれくらい減ったかを見てください。"
      : "写真Bは食べ終わったあとのトレーです。料理ごとに、どれくらい食べたかを推定してください。",
    "",
    `子ども：${p.ageLabel}、${kind}、${al}`,
    `献立（${p.mealName}）：`,
    dishLines,
    "",
    "手順：",
    "1. 写真Bの器を1つずつ見て、献立のどの料理か（番号）を決める。ごはん・おかゆは茶碗、汁物は汁椀、おかずは皿や小鉢、飲み物はコップ。",
    "   写真Aと写真Bで器の柄や置き場所が違っても、同じ料理を入れた器として対応づける。",
    "2. その器の中に何がどれだけ残っているかを、seen に短く書く（例：「茶碗は空。米粒が数粒」「皿にケーキが半分ほど」「コップに牛乳が底から1cm」）。",
    "3. seen をもとに、remain に「器に残っている量」を、写真Aで出した量を100としたパーセント（0〜100の整数）で書く。",
    "   食べた量ではなく、残っている量です。半分残っていれば 50、ほとんど残っていなければ 5 以下。",
    "",
    "判断の基準：",
    "- 器が空で、食べかす・粒・汁の跡・汚れだけ → remain は 0。食べ残しとは数えない。",
    "- 料理が写真Bに見当たらず、その料理の器が空（食べかすだけ）なら、食べ終えたとみなして remain は 0。",
    "- 器ごと写っていない・ぼやけて中が見えないなど、本当に判断できないときだけ remain を -1 にする。",
    "- トレーや器の外にこぼれたもの、スプーン・エプロンは、残しに数えない。",
    "- ケーキ・パン・おにぎりのように数切れに分かれた料理は、写真Aの切れ数・大きさと比べて残りの割合を見積もる。",
    "- 飲み物（牛乳・お茶・ミルク）はコップの内側を特に注意して見る：",
    "  ・コップの底や地の色・模様が見えて、白い跡や薄い膜・数滴だけ → remain は 0〜5。",
    "  ・白い液体の面がある（縁より下に水平な境目・影・光の反射がある、または底が白一色で見えない）→ 牛乳が残っている。その高さから割合を見積もる。",
    "  ・白いコップでは牛乳と見分けにくいので、液面の境目・影・反射を探す。底の模様が見えないのに「空」と決めつけない。",
    "- left には、残っていると見分けられた食材だけを、その料理の食材の候補名から入れる。",
    "  ケーキ・パン・ハンバーグ・混ぜごはんのように食材が混ざって見分けられない料理、調味料・油・粉は left に入れない（空にする）。",
    "",
    "no には献立の番号、name には献立の料理名をそのまま書いてください。献立の料理はすべて1回ずつ出力してください。",
    "comment：保護者に向けたひとことを1〜2文、です・ます調で書いてください。子どもや保護者を責めない書き方にし、推測を断定しないでください。",
  ].join("\n");
}

/**
 * 残っている割合（%）→ 食べた量。AI には区分ではなく「残り」を数字で答えさせ、区分はここで決める
 * （「少し」が「少し残した」と取り違えられるのを防ぐ）。
 * 残り5%以下→完食／25%以下→ほぼ完食／65%以下→半分／92%以下→少し／それより多い→食べず
 */
export function amountFromRemain(remain: number): (typeof PHOTO_AMOUNTS)[number] | null {
  if (!Number.isFinite(remain) || remain < 0) return null;
  if (remain <= 5) return "完食";
  if (remain <= 25) return "ほぼ完食";
  if (remain <= 65) return "半分";
  if (remain <= 92) return "少し";
  return "食べず";
}

/** 構造化出力のスキーマ。seen（見えたもの）を先に書かせてから、残りの割合を答えさせる */
export const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    dishes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          no: { type: "integer" },
          name: { type: "string" },
          seen: { type: "string" },
          remain: { type: "integer" },
          left: { type: "array", items: { type: "string" } },
        },
        required: ["no", "name", "seen", "remain", "left"],
        additionalProperties: false,
      },
    },
    comment: { type: "string" },
  },
  required: ["dishes", "comment"],
  additionalProperties: false,
} as const;

const cut = (s: unknown, n = 200) => (typeof s === "string" ? s.trim().slice(0, n) : "");

/** AI の出力を献立に合わせて正規化する。番号（no）で対応づけ、なければ料理名で */
export function normalizeAi(raw: unknown, dishes: ResolvedDish[]): AiResult {
  const r = (raw && typeof raw === "object" ? raw : {}) as { dishes?: unknown; comment?: unknown };
  const list = Array.isArray(r.dishes) ? (r.dishes as Record<string, unknown>[]) : [];
  const used = new Set<Record<string, unknown>>();
  const out = dishes.map((d, i) => {
    let hit = list.find((x) => !used.has(x) && x?.no === i + 1);
    if (!hit) hit = list.find((x) => !used.has(x) && typeof x?.name === "string" && (x.name.trim() === d.name || x.name.trim() === d.key));
    if (!hit) hit = list.find((x) => !used.has(x) && typeof x?.name === "string" && x.name.trim().length >= 2 && (d.name.includes(x.name.trim()) || x.name.trim().includes(d.name)));
    if (hit) used.add(hit);
    const amount = !hit ? null
      : typeof hit.remain === "number" ? amountFromRemain(hit.remain)
        // 以前の形式（amount を直接返す）にも対応
        : typeof hit.amount === "string" && (AMOUNTS as readonly string[]).includes(hit.amount) ? hit.amount : null;
    const left = hit && amount !== "完食" && d.ing.length >= 2 && Array.isArray(hit.left)
      ? (hit.left as unknown[]).filter((x): x is string => typeof x === "string" && d.ing.includes(x))
      : [];
    return { key: d.key, name: d.name, amount, left: [...new Set(left)], seen: hit ? cut(hit.seen, 80) : "" };
  });
  return { dishes: out, comment: cut(r.comment) };
}

/** 解析エラーコード → 画面の文言 */
export function aiErrorText(code: string, status?: number): string {
  switch (code) {
    case "not_granted": return "AIの利用が許可されませんでした";
    case "no_credit": return "AIのクレジットが足りません。管理者に、Claude Console の Billing でクレジットを入れてもらってください";
    case "rate_limited": return "混み合っています。少し待ってからもう一度お試しください";
    case "server_error": return `解析サーバーがエラーを返しました（${status ?? "?"}）`;
    case "not_connected": return "AI解析がつながっていません";
    default: return "解析できませんでした";
  }
}
