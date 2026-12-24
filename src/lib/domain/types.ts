import type { Amount, ChildType, MealId, Stage } from "./constants";

export interface Facility { id: string; code: string; name: string; area: string; status: string; labo_id: string | null; food_master?: string | null }
export interface ClassRow { id: string; facility_id: string; name: string; age_label: string; sort: number }
export interface Child {
  id: string; facility_id: string; class_id: string | null; family_id: string | null;
  name: string; call_name: string; birth_date: string | null; age_label: string;
  type: ChildType; stage: Stage | null; home_stage: Stage | null; allergies: string[];
  height_cm: number | null; weight_kg: number | null; measured_on: string | null; active: boolean; sex: string | null;
}
export interface MenuItem {
  id: string; facility_id: string; served_on: string; slot: string; stage: string; name: string;
  ingredients: string[]; is_first: boolean; substitutes: Record<string, string>; is_main: boolean; sort: number;
  en: number | null; pr: number | null; fat: number | null; salt: number | null; ca: number | null; fe: number | null;
  [k: string]: unknown;
}
export interface DishEntry { a?: Amount | null; left?: string[]; reason?: string; ai?: boolean }
export type MealsData = Record<MealId, Record<string, DishEntry>>;
export interface MilkEntry { slot: string; ml: number }
export interface MealRecord {
  id: string; child_id: string; facility_id: string; date: string; meals: MealsData; milk: MilkEntry[];
  comment: string; absent: boolean; status: "draft" | "sent" | "edited"; photo_show: boolean;
  updated_at: string; sent_at: string | null;
}
export interface Publication {
  child_id: string; date: string; sent_at: string;
  payload: { meals: MealsData; milk: MilkEntry[]; comment: string; photoShow: boolean; photoPath: string | null };
}
/** 子どもに出した料理（アレルギー代替つき） */
export interface ResolvedDish { key: string; name: string; ing: string[]; first: boolean; main: boolean; sub: { al: string; to: string } | null }
