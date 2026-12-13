import type { ChildType, Stage } from "./constants";

/** 生年月日から月齢（か月） */
export function ageMonths(birth: string | null, on: Date = new Date()): number | null {
  if (!birth) return null;
  const b = new Date(birth + "T00:00:00");
  let m = (on.getFullYear() - b.getFullYear()) * 12 + (on.getMonth() - b.getMonth());
  if (on.getDate() < b.getDate()) m -= 1;
  return Math.max(0, m);
}

export function ageLabel(child: { birth_date: string | null; age_label: string }, on?: Date): string {
  const m = ageMonths(child.birth_date, on);
  if (m == null) return child.age_label;
  if (m < 12) return `${m}ヶ月`;
  const y = Math.floor(m / 12), r = m % 12;
  return r ? `${y}歳${r}ヶ月` : `${y}歳`;
}

/** 月齢から区分を推定（管理画面の取り込みで使う。基準：〜1歳6ヶ月は離乳食、〜2歳は1〜2歳、3歳以上は幼児） */
export function typeFromMonths(m: number): { type: ChildType; stage: Stage | null } {
  if (m < 7) return { type: "baby", stage: "初期" };
  if (m < 9) return { type: "baby", stage: "中期" };
  if (m < 12) return { type: "baby", stage: "後期" };
  if (m < 18) return { type: "baby", stage: "完了期" };
  if (m < 36) return { type: "infant", stage: null };
  return { type: "toddler", stage: null };
}
