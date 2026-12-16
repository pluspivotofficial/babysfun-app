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
  hasSample: boolean;
  ageLabel: string;
  type: "baby" | "infant" | "toddler";
  stage: string | null;
  allergies: string[];
  mealName: string;
  dishes: ResolvedDish[];
}

export function buildPrompt(p: PromptInput): string {
  const kind = p.type === "baby" ? `離乳食 ${p.stage ?? ""}`.trim() : "幼児食";
  const al = p.allergies.length ? `アレルギー除去：${p.allergies.join("・")}` : "アレルギー除去：なし";
  const dishLines = p.dishes
    .map((d) => `- ${d.name}（食材：${d.ing.length ? d.ing.join("・") : "なし"}）${d.sub ? `※${d.sub.al}除去のため「${d.sub.to}」に差し替え` : ""}`)
    .join("\n");
  return [
    "あなたは保育園の給食の喫食記録を手伝うアシスタントです。",
    p.hasSample
      ? "写真は2枚です。1枚目が配膳直後の見本、2枚目が食べ終わったあとのトレーです。見本と比べて、どれくらい食べたかを推定してください。"
      : "写真は食べ終わったあとのトレーです。どれくらい食べたかを推定してください。",
    "",
    `子ども：${p.ageLabel}、${kind}、${al}`,
    `献立（${p.mealName}）：`,
    dishLines,
    "",
    `料理ごとに、食べた量を「${PHOTO_AMOUNTS.join("／")}」から1つ選んでください。`,
    "ルール：",
    "- 器が空、または跡だけなら「完食」。8割以上食べていれば「ほぼ完食」。",
    "- 残っている食材が見分けられるときだけ、上の食材の候補名から left に入れてください。見分けられなければ空にします。",
    "- 写真で判断できない料理は confidence を 0.3 以下にしてください。confidence は 0〜1 の数値です。",
    "- name には献立の料理名をそのまま書いてください。",
    "comment：保護者に向けたひとことを1〜2文、です・ます調で書いてください。子どもや保護者を責めない書き方にし、推測を断定しないでください。",
    "notes：保育士向けのメモ（写真の写り方など）があれば短く書いてください。なければ空文字にします。",
    '出力は JSON のみ：{"dishes":[{"name":"","amount":"","left":[],"confidence":0}],"comment":"","notes":""}',
  ].join("\n");
}

/** 構造化出力のスキーマ */
export const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    dishes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          amount: { type: "string" },
          left: { type: "array", items: { type: "string" } },
          confidence: { type: "number" },
        },
        required: ["name", "amount", "left", "confidence"],
        additionalProperties: false,
      },
    },
    comment: { type: "string" },
    notes: { type: "string" },
  },
  required: ["dishes", "comment", "notes"],
  additionalProperties: false,
} as const;

const cut = (s: unknown, n = 200) => (typeof s === "string" ? s.trim().slice(0, n) : "");

/** AI の出力を献立に合わせて正規化する */
export function normalizeAi(raw: unknown, dishes: ResolvedDish[]): AiResult {
  const r = (raw && typeof raw === "object" ? raw : {}) as { dishes?: unknown; comment?: unknown; notes?: unknown };
  const list = Array.isArray(r.dishes) ? (r.dishes as Record<string, unknown>[]) : [];
  const out = dishes.map((d) => {
    const hit = list.find((x) => {
      const n = typeof x?.name === "string" ? x.name.trim() : "";
      if (!n) return false;
      return n === d.name || n === d.key || n.includes(d.name.slice(0, 4));
    });
    const amount = hit && typeof hit.amount === "string" && (AMOUNTS as readonly string[]).includes(hit.amount) ? hit.amount : null;
    const left = hit && d.ing.length >= 2 && Array.isArray(hit.left)
      ? (hit.left as unknown[]).filter((x): x is string => typeof x === "string" && d.ing.includes(x))
      : [];
    const confidence = hit && typeof hit.confidence === "number" && Number.isFinite(hit.confidence) ? hit.confidence : null;
    return { key: d.key, name: d.name, amount, left: [...new Set(left)], confidence };
  });
  return { dishes: out, comment: cut(r.comment), notes: cut(r.notes) };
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
