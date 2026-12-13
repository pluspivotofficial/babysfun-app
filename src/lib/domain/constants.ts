// 試作 BF モジュールの定数（園・保護者・管理で共通）
export const AMOUNTS = ["おかわり", "完食", "ほぼ完食", "半分", "少し", "食べず"] as const;
export type Amount = (typeof AMOUNTS)[number];
export const isFull = (a?: string | null) => a === "おかわり" || a === "完食" || a === "ほぼ完食";
export const RATIO: Record<Amount, number> = { おかわり: 1.1, 完食: 1, ほぼ完食: 0.9, 半分: 0.5, 少し: 0.25, 食べず: 0 };
/** メーターの段数（0〜3） */
export const LEVEL: Record<string, number> = { おかわり: 3, 完食: 3, "完食（おかわり）": 3, ほぼ完食: 3, 完飲: 3, 半分: 2, 少し: 1, 食べず: 0 };

export const REASONS = ["苦手そう", "時間切れ", "眠そう", "体調", "その他"] as const;
export const PHRASES = [
  "よく食べました",
  "初めての食材も問題なく食べました",
  "自分でスプーンを持って食べました",
  "眠くなって少なめでした",
  "おかわりしました",
  "苦手な野菜もひと口がんばりました",
] as const;

export const MEALS = [
  { id: "lunch", name: "昼食", slot: "昼食", time: "11:00" },
  { id: "snack", name: "おやつ", slot: "おやつ", time: "15:00" },
] as const;
export type MealId = (typeof MEALS)[number]["id"];

export const MILK_SLOTS = ["午前", "昼食後", "おやつ"] as const;
export const MILK_ML = [80, 120, 160, 200, 240] as const;
export const SEND_DEADLINE = "16:30";

export const STAGES = ["初期", "中期", "後期", "完了期"] as const;
export type Stage = (typeof STAGES)[number];
export type ChildType = "baby" | "infant" | "toddler";

/** 特定原材料など（献立Labo の表記に合わせる） */
export const ALLERGENS = [
  "卵", "乳", "小麦", "えび", "かに", "くるみ", "そば", "落花生",
  "アーモンド", "あわび", "いか", "いくら", "オレンジ", "カシューナッツ", "キウイフルーツ", "牛肉", "ごま",
  "さけ", "さば", "大豆", "鶏肉", "バナナ", "豚肉", "マカダミアナッツ", "もも", "やまいも", "りんご", "ゼラチン",
] as const;

export const FAC_STATUS = {
  p0: "先行導入",
  ready: "準備済み",
  brief: "説明済み",
  none: "未接触",
} as const;
export type FacStatus = keyof typeof FAC_STATUS;
