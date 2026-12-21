// 献立CSV の解析（§5.6）。純粋関数。
import { guessMap, type FieldDef } from "./parse";
import { parseDate } from "./dates";
import { NUT_KEYS, NUT_LABELS, expandItems } from "../../domain/menu";
import type { MenuItem } from "../../domain/types";

export const MENU_FIELDS: FieldDef[] = [
  { key: "facId", label: "施設ID", req: true, cands: ["施設ID", "園ID", "施設コード"] },
  { key: "facName", label: "施設名", cands: ["施設名", "園名"] },
  { key: "date", label: "提供日", req: true, cands: ["提供日", "日付"] },
  { key: "slot", label: "提供時間帯", req: true, cands: ["提供時間帯", "時間帯"] },
  { key: "stage", label: "月齢区分", req: true, cands: ["月齢区分", "区分"] },
  { key: "name", label: "献立名", req: true, cands: ["献立名", "料理名", "メニュー名"] },
  { key: "ing", label: "食材名", cands: ["食材名", "食材"] },
  ...NUT_KEYS.map((k) => ({ key: k, label: NUT_LABELS[k].n, cands: k === "pr" ? ["たんぱく質", "タンパク質"] : [NUT_LABELS[k].n] })),
];

export const MENU_TEMPLATE = [
  "施設ID,施設名,提供日,提供時間帯,月齢区分,献立名,食材名," + NUT_KEYS.map((k) => NUT_LABELS[k].n).join(","),
  "K1001,ひまわり保育園,2027/01/05,昼食,幼児,鶏とほうれん草の和風スパゲティ,鶏肉、玉ねぎ、ほうれん草、スパゲティ,250,12.3,8.1,2.0,32.5,320,40,1.2,90,0.12,0.15,12,1.1",
  "K1001,ひまわり保育園,2027/01/05,おやつ,幼児,きなこトースト,食パン、きな粉,120,4.0,3.2,1.1,18.0,80,20,0.6,0,0.05,0.03,0,0.4",
  "K1001,ひまわり保育園,2027/01/05,昼食,乳児,牛乳,牛乳,82,4.0,4.6,0,6.0,183,136,0,46,0.05,0.18,1,0.1",
].join("\r\n");

export const SLOT_OK = ["午前食", "昼食", "おやつ", "補食", "夕食"];
const SLOT_ALIAS: Record<string, string> = { 午前: "午前食", 午前おやつ: "午前食", ひるごはん: "昼食", 午後おやつ: "おやつ", 間食: "おやつ", 夕食: "夕食" };
export const STAGE_OK = ["初期", "中期", "後期", "完了期", "乳児", "幼児"];

export interface MItem { date: string; slot: string; stage: string; name: string; ing: string[]; n: Record<string, number | null>; laboFac: string }
export interface MenuResult {
  missingCols: string[]; noNut: string[]; items: MItem[]; errors: { line: number; msgs: string[] }[];
  facs: { laboId: string; name: string; facilityId: string | null; code: string | null; months: string[] }[];
  range: { from: string; to: string } | null; days: number;
  counts: Record<string, Record<string, number>>;            // 時間帯 → 区分 → 件数（展開前）
  averages: { stage: string; days: number; en: number; pr: number; salt: number }[];
  overwrite: { facility: string; ym: string }[];
}

export function toMenuItems(items: MItem[], facilityId: string): MenuItem[] {
  const seq = new Map<string, number>();
  return items.map((it, i) => {
    const k = `${it.date}|${it.slot}|${it.stage}`;
    const s = seq.get(k) ?? 0; seq.set(k, s + 1);
    return { id: `m${i}`, facility_id: facilityId, served_on: it.date, slot: it.slot, stage: it.stage, name: it.name, ingredients: it.ing,
      is_first: false, substitutes: {}, is_main: false, sort: (SLOT_OK.indexOf(it.slot) * 100) + s, ...it.n } as MenuItem;
  });
}

export function analyzeMenu(headers: string[], rows: string[][], facilities: { id: string; code: string; name: string; labo_id: string | null }[],
  imported: { facility_id: string; ym: string }[]): MenuResult {
  const map = guessMap(headers, MENU_FIELDS);
  const missingCols = MENU_FIELDS.filter((f) => f.req && map[f.key] < 0).map((f) => f.label);
  const noNut = NUT_KEYS.filter((k) => map[k] < 0).map((k) => NUT_LABELS[k].n);
  const empty: MenuResult = { missingCols, noNut, items: [], errors: [], facs: [], range: null, days: 0, counts: {}, averages: [], overwrite: [] };
  if (missingCols.length) return empty;
  const get = (r: string[], k: string) => (map[k] >= 0 ? (r[map[k]] ?? "").trim() : "");
  const items: MItem[] = [];
  const errors: MenuResult["errors"] = [];
  const facName = new Map<string, string>();
  rows.forEach((r, i) => {
    const msgs: string[] = [];
    const lab = get(r, "facId").toUpperCase();
    if (!lab) msgs.push("施設IDが空です");
    const ds = get(r, "date");
    const date = parseDate(ds);
    if (!date) msgs.push(`提供日『${ds}』を読めません`);
    const sr = get(r, "slot");
    const slot = SLOT_OK.includes(sr) ? sr : SLOT_ALIAS[sr];
    if (!slot) msgs.push(`提供時間帯『${sr}』は使えません（午前食・昼食・おやつ・補食・夕食）`);
    const stage = get(r, "stage");
    if (!STAGE_OK.includes(stage)) msgs.push(`月齢区分『${stage}』は使えません（${STAGE_OK.join("・")}）`);
    const name = get(r, "name");
    if (!name) msgs.push("献立名が空です");
    const n: Record<string, number | null> = {};
    for (const k of NUT_KEYS) {
      const v = get(r, k);
      if (!v) { n[k] = null; continue; }
      const x = Number(v.replace(/,/g, ""));
      if (!Number.isFinite(x) || x < 0) { msgs.push(`${NUT_LABELS[k].n}『${v}』が数値ではありません`); n[k] = null; } else n[k] = x;
    }
    if (msgs.length) { errors.push({ line: i + 2, msgs }); return; }
    if (lab && !facName.has(lab)) facName.set(lab, get(r, "facName"));
    items.push({ date: date!, slot: slot!, stage, name, ing: get(r, "ing").split(/[、,，]/).map((s) => s.trim()).filter(Boolean), n, laboFac: lab });
  });
  const facs = [...facName.entries()].map(([laboId, name]) => {
    const f = facilities.find((x) => (x.labo_id ?? "").toUpperCase() === laboId);
    const months = [...new Set(items.filter((it) => it.laboFac === laboId).map((it) => it.date.slice(0, 7)))].sort();
    return { laboId, name: f?.name ?? name, facilityId: f?.id ?? null, code: f?.code ?? null, months };
  });
  const dates = [...new Set(items.map((i) => i.date))].sort();
  const counts: MenuResult["counts"] = {};
  for (const it of items) { counts[it.slot] ??= {}; counts[it.slot][it.stage] = (counts[it.slot][it.stage] ?? 0) + 1; }
  // 区分ごとの1日あたり平均（乳児0.8倍・平日牛乳を反映）
  const expanded = facs.flatMap((f) => expandItems(toMenuItems(items.filter((it) => it.laboFac === f.laboId), f.laboId), { milk: true }));
  const averages = STAGE_OK.filter((s) => expanded.some((e) => e.stage === s)).map((s) => {
    const list = expanded.filter((e) => e.stage === s);
    const dayKeys = new Set(list.map((e) => `${e.facility_id}|${e.served_on}`));
    const sum = (k: string) => list.reduce((a, e) => a + (Number(e[k]) || 0), 0);
    return { stage: s, days: dayKeys.size, en: sum("en") / dayKeys.size, pr: sum("pr") / dayKeys.size, salt: sum("salt") / dayKeys.size };
  });
  const overwrite = facs.flatMap((f) => (f.facilityId ? f.months.filter((m) => imported.some((x) => x.facility_id === f.facilityId && x.ym === m)).map((ym) => ({ facility: f.name, ym })) : []));
  return { missingCols, noNut, items, errors, facs, range: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null, days: dates.length, counts, averages, overwrite };
}
