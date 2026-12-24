// 食材チェックの食材マスタ（献立Labo）の読み取り。列：施設ID,施設名,月齢区分,食品群,食材ID,食材名
import { guessMap, type FieldDef } from "./parse";
import { FC_STAGES, isFcStage, type FcStage } from "../../domain/foodcheck";

export const FOOD_MASTER_FIELDS: FieldDef[] = [
  { key: "facId", label: "施設ID", req: true, cands: ["施設ID", "施設コード"] },
  { key: "facName", label: "施設名", cands: ["施設名"] },
  { key: "stage", label: "月齢区分", req: true, cands: ["月齢区分", "区分", "段階"] },
  { key: "group", label: "食品群", cands: ["食品群", "食品分類", "分類"] },
  { key: "foodId", label: "食材ID", req: true, cands: ["食材ID", "食品ID", "食材コード", "食品番号"] },
  { key: "name", label: "食材名", req: true, cands: ["食材名", "食品名"] },
];
export const FOOD_MASTER_TEMPLATE = "施設ID,施設名,月齢区分,食品群,食材ID,食材名\r\n1,〇〇保育園,初期,穀類,45,精白米";

/** 月齢区分の表記ゆれ（離乳初期・離乳食中期 など） */
export function normStage(raw: string): FcStage | null {
  const s = raw.replace(/[\s　]/g, "").replace(/^離乳食?/, "");
  if (isFcStage(s)) return s;
  if (/^初/.test(s)) return "初期";
  if (/^中/.test(s)) return "中期";
  if (/^後/.test(s)) return "後期";
  if (/^完了/.test(s)) return "完了期";
  if (/乳児|幼児/.test(s)) return "乳児食";
  return null;
}

export interface MasterFood { laboFac: string; facName: string; id: string; name: string; stage: FcStage; group: string; sort: number }
export interface MasterResult {
  missingCols: string[];
  masters: { laboId: string; name: string; count: number; byStage: Partial<Record<FcStage, number>>; facilityIds: string[] }[];
  foods: MasterFood[];
  errors: { line: number; msgs: string[] }[];
}

/** CSV（1行目は列名）を読む。facilities：labo_id が同じ保育園を自動でつなぐため */
export function analyzeFoodMaster(headers: string[], rows: string[][], facilities: { id: string; labo_id: string | null }[]): MasterResult {
  const map = guessMap(headers, FOOD_MASTER_FIELDS);
  const missingCols = FOOD_MASTER_FIELDS.filter((f) => f.req && map[f.key] < 0).map((f) => f.label);
  const out: MasterResult = { missingCols, masters: [], foods: [], errors: [] };
  if (missingCols.length) return out;
  const cell = (r: string[], k: string) => (map[k] >= 0 ? (r[map[k]] ?? "").trim() : "");
  const seen = new Set<string>();
  rows.forEach((r, i) => {
    const line = i + 2, msgs: string[] = [];
    const laboFac = cell(r, "facId"), id = cell(r, "foodId"), name = cell(r, "name"), rawStage = cell(r, "stage");
    const stage = normStage(rawStage);
    if (!laboFac) msgs.push("施設IDがありません");
    if (!id) msgs.push("食材IDがありません");
    if (!name) msgs.push("食材名がありません");
    if (!stage) msgs.push(`月齢区分「${rawStage}」が読めません（${FC_STAGES.join("・")}）`);
    const key = `${laboFac}|${id}`;
    if (!msgs.length && seen.has(key)) msgs.push(`食材ID ${id} が重複しています`);
    if (msgs.length || !stage) { out.errors.push({ line, msgs }); return; }
    seen.add(key);
    out.foods.push({ laboFac, facName: cell(r, "facName"), id, name, stage, group: cell(r, "group"), sort: i });
  });
  for (const f of out.foods) {
    let m = out.masters.find((x) => x.laboId === f.laboFac);
    if (!m) {
      m = { laboId: f.laboFac, name: f.facName, count: 0, byStage: {}, facilityIds: facilities.filter((x) => x.labo_id === f.laboFac).map((x) => x.id) };
      out.masters.push(m);
    }
    m.count++;
    m.byStage[f.stage] = (m.byStage[f.stage] ?? 0) + 1;
  }
  return out;
}
