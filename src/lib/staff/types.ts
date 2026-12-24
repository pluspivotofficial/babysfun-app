// 保育園の入力画面（園側）で使う型
import type { Child, DishEntry, MealsData, MenuItem, MilkEntry } from "@/lib/domain/types";
import type { MealId } from "@/lib/domain/constants";
import type { FcCheck, FcFood } from "@/lib/domain/foodcheck";

export type StaffRole = "admin" | "staff";
export interface StaffMe { id: string; name: string; role: StaffRole; tutorial_done: boolean }
export interface StaffMember { id: string; name: string; role: StaffRole; active: boolean }

/** 画面で持つ記録（日付×園児） */
export interface Rec {
  id: string | null;
  meals: MealsData;
  milk: MilkEntry[];
  comment: string;
  absent: boolean;
  status: "draft" | "sent" | "edited";
  photo_show: boolean;
  sent_at: string | null;
}

export interface PhotoRow {
  id: string;
  kind: "after" | "sample";
  meal: MealId;
  child_id: string | null;
  class_id: string | null;
  child_type: "baby" | "infant" | "toddler" | null;
  storage_path: string;
  created_at: string;
  url: string | null;
}

export interface AiDish { key: string; name: string; amount: string | null; left: string[]; /** AIが写真で見えたもの */ seen?: string; /** 保育士が直す前のAIの推定 */ aiAmount?: string | null }
/** photo_path：解析に使った食後写真（撮り直したかの判定に使う） */
export interface AiResult { dishes: AiDish[]; comment: string; photo_path?: string }
export interface AnalysisRow { child_id: string; meal: MealId; created_at: string; model: string; result: AiResult }

export interface StaffMessage {
  id: string; kind: string; body: string; created_at: string; read_at: string | null;
  child_id: string | null; childName: string; className: string;
}

export interface StaffCtx {
  me: StaffMe;
  facility: { id: string; code: string; name: string };
  /** 0歳クラスの食材チェック（園に食材マスタがないとき・0歳クラスの子がいないときは null） */
  food: {
    /** 無効にした食材も入る（enabled=false） */
    foods: FcFood[]; checks: Record<string, FcCheck[]>;
    /** 家族ごとの、保護者アプリにつながっている人数 */
    accounts: Record<string, number>;
    /** 0歳クラスを終えた子（記録あり）の id */
    done: string[];
  } | null;
  date: string;
  classes: { id: string; name: string; age_label: string }[];
  children: Child[];
  items: MenuItem[];
  records: Record<string, Rec>;
  photos: PhotoRow[];
  analyses: AnalysisRow[];
  messages: StaffMessage[];
  staff: StaffMember[];
  ai: { connected: boolean; model: string };
  /** 日付の切り替えで選べる範囲（今日の前後30日）と、そのうち献立がある日 */
  dateRange: { from: string; to: string; today: string; menuDates: string[] };
}

export type { DishEntry, MealsData, MilkEntry };

export const blankRec = (): Rec => ({
  id: null, meals: { lunch: {}, snack: {} }, milk: [], comment: "", absent: false, status: "draft", photo_show: false, sent_at: null,
});
