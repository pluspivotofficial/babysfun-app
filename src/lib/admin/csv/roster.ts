// 園児情報CSV の解析（§5.2）。DB の現状（施設・園児・クラス・家族）を受け取り、行ごとの判定を返す純粋関数。
import type { FieldDef } from "./parse";
import { ageLabelOf, monthsBetween, parseMonth } from "./dates";
import { parseAllergy } from "./allergy";
import { typeFromMonths } from "../../domain/age";

export const ROSTER_FIELDS: FieldDef[] = [
  { key: "facId", label: "施設ID", cands: ["施設ID", "園ID", "施設コード"], note: "献立Laboの施設IDで保育園に振り分け。未登録の施設は取り込むときに新しく登録" },
  { key: "facName", label: "施設名", cands: ["施設名", "施設", "園名"] },
  { key: "id", label: "園児ID", req: true, cands: ["園児ID", "児童ID", "園児コード", "園児番号", "ID"], note: "年度をまたいでも変わらないID。同じIDの子に上書きします" },
  { key: "cls", label: "クラス", req: true, cands: ["クラス", "クラス名", "組"] },
  { key: "name", label: "名前（苗字なし）", req: true, cands: ["名前", "氏名", "園児名", "児童名"] },
  { key: "sex", label: "性別", cands: ["性別"] },
  { key: "birth", label: "生年月", req: true, cands: ["生年月", "生年月日", "誕生年月", "誕生日"] },
  { key: "height", label: "身長（cm）", cands: ["身長", "身長(cm)", "身長（cm）"] },
  { key: "weight", label: "体重（kg）", cands: ["体重", "体重(kg)", "体重（kg）"] },
  { key: "sibling", label: "きょうだい", cands: ["きょうだい(園児ID)", "兄弟", "兄弟関係", "きょうだい", "兄弟グループ", "世帯ID", "家族ID"], note: "きょうだいの園児ID（スラッシュ区切り）から、1家族＝1つの招待コードにまとめます" },
  { key: "allergy", label: "アレルギー（除去品目）", cands: ["アレルギー", "除去品目", "除去食", "アレルゲン", "除去"] },
];

export const ROSTER_TEMPLATE = [
  "施設ID,施設名,園児ID,クラス,氏名,性別,生年月,身長(cm),体重(kg),きょうだい(園児ID),アレルギー",
  "904,〇〇保育園,4,0歳クラス,たけし,男児,2026/01,70.0,8.0,5,えび、かに、その他（キウイ）",
  "904,〇〇保育園,5,1歳クラス,はなこ,女児,2025/01,80.0,11.0,4,",
].join("\r\n");

export interface RFacility { id: string; code: string; name: string; labo_id: string | null }
export interface RClass { id: string; facility_id: string; name: string; age_label: string }
export interface RFamily { id: string; facility_id: string; labo_family_id: string | null }
export interface RChild {
  id: string; facility_id: string; labo_child_id: string | null; name: string; call_name: string; sex: string | null;
  birth_date: string | null; allergies: string[]; height_cm: number | null; weight_kg: number | null;
  class_id: string | null; family_id: string | null; active: boolean;
}
export interface RosterInput {
  rows: string[][]; map: Record<string, number>; targetFacilityId: string; today: string;
  facilities: RFacility[]; classes: RClass[]; families: RFamily[]; children: RChild[];
}
export type RKind = "new" | "update" | "same" | "error" | "out";
export type ClassPlan = { id: string; name: string } | { newName: string };
export type FamilyPlan = { familyId: string } | { newKey: string; laboFamilyId: string | null };
export interface RRow {
  line: number; kind: RKind; errors: string[]; warnings: string[]; changes: string[]; changed: string[];
  facKey: string;            // 施設の id、未登録なら "new:{施設ID}"
  laboId: string; name: string; sex: string; birth: string | null; months: number | null; ageLabel: string;
  type: "baby" | "infant" | "toddler" | null; stage: string | null; clsName: string; cls: ClassPlan | null;
  allergies: string[]; prevAllergies: string[] | null; height: number | null; weight: number | null;
  family: FamilyPlan | null; sibNames: string[]; existingId: string | null; firstMeasure: boolean;
}
export interface RosterResult {
  rows: RRow[]; byLaboId: boolean; excludedOther: number;
  newFacs: { laboId: string; name: string }[];
  facilityIds: string[];                       // 今回のCSVに出てきた登録済み施設
  missing: { id: string; name: string; facility_id: string }[];
  alChanges: { name: string; from: string[]; to: string[] }[];
  counts: Record<RKind, number>;
}

const num = (s: string) => { const t = s.replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).trim(); return t === "" ? null : Number(t); };
const sameArr = (a: string[], b: string[]) => a.join("・") === b.join("・");
const ageOfClass = (m: number) => `${Math.floor(m / 12)}歳`;

export function analyzeRoster(inp: RosterInput): RosterResult {
  const { rows, map, today } = inp;
  const get = (r: string[], k: string) => (map[k] != null && map[k] >= 0 ? (r[map[k]] ?? "").trim() : "");
  const byLaboId = map.facId != null && map.facId >= 0;
  const target = inp.facilities.find((f) => f.id === inp.targetFacilityId) ?? null;
  const facByLabo = new Map(inp.facilities.filter((f) => f.labo_id).map((f) => [f.labo_id!.toUpperCase(), f]));
  const newFacs = new Map<string, string>();
  let excludedOther = 0;
  const out: RRow[] = [];
  const seen = new Set<string>();
  const existingKey = (fac: string, id: string) => `${fac}|${id}`;
  const exist = new Map(inp.children.filter((c) => c.labo_child_id).map((c) => [existingKey(c.facility_id, c.labo_child_id!), c]));
  const sibRaw: { row: RRow; sids: string[] }[] = [];

  rows.forEach((r, i) => {
    const line = i + 2;
    const errors: string[] = [], warnings: string[] = [];
    // 施設
    let facKey = inp.targetFacilityId;
    if (byLaboId) {
      const lab = get(r, "facId").toUpperCase();
      if (!lab) { errors.push("施設IDが空です"); facKey = ""; }
      else {
        const f = facByLabo.get(lab);
        if (f) facKey = f.id;
        else { facKey = `new:${lab}`; if (!newFacs.has(lab)) newFacs.set(lab, get(r, "facName")); }
      }
    } else if (map.facName != null && map.facName >= 0) {
      const fn = get(r, "facName");
      if (fn && target && ![target.name, target.code, target.labo_id ?? ""].filter(Boolean).some((x) => x === fn || x.toUpperCase() === fn.toUpperCase())) {
        excludedOther++;
        return;
      }
    }
    // ID
    const laboId = get(r, "id");
    if (!laboId) errors.push("園児IDが空です");
    else if (seen.has(existingKey(facKey, laboId))) errors.push("園児IDが重複しています");
    else seen.add(existingKey(facKey, laboId));
    const ex = laboId && facKey && !facKey.startsWith("new:") ? exist.get(existingKey(facKey, laboId)) ?? null : null;
    // 名前
    const name = get(r, "name");
    if (!name) errors.push("氏名が空です");
    else if (/[\s　]/.test(name)) warnings.push("名前に空白があります。苗字が入っていないか確認してください");
    // 生年月
    const ym = parseMonth(get(r, "birth"));
    let months: number | null = null;
    if (!ym) errors.push("生年月を読めません（例：2025/02）");
    else {
      months = monthsBetween(ym, today);
      if (months < 0 || months > 84) errors.push("生年月が範囲外です");
    }
    // アレルギー
    const al = parseAllergy(get(r, "allergy"));
    if (al.unknown.length) warnings.push(`アレルギーの『${al.unknown.join("・")}』は品目一覧にない表記です。そのまま登録するので、園の除去食の登録と合っているか確認してください`);
    // 身長・体重
    const h = num(get(r, "height"));
    if (h != null && (!Number.isFinite(h) || h < 40 || h > 130)) errors.push("身長が範囲外です（40〜130cm）");
    const w = num(get(r, "weight"));
    if (w != null && (!Number.isFinite(w) || w < 2 || w > 35)) errors.push("体重が範囲外です（2〜35kg）");
    // 性別
    const sx = get(r, "sex");
    let sex = "";
    if (sx.includes("女")) sex = "女児";
    else if (sx.includes("男")) sex = "男児";
    else if (sx) warnings.push(`性別『${sx}』を読めません`);

    const t = months != null && months >= 0 ? typeFromMonths(months) : null;
    const clsName = get(r, "cls");
    const row: RRow = {
      line, kind: "new", errors, warnings, changes: [], changed: [], facKey, laboId, name, sex,
      birth: ym ? `${ym}-01` : null, months, ageLabel: months != null && months >= 0 ? ageLabelOf(months) : "",
      type: t?.type ?? null, stage: t?.type === "baby" ? t.stage : null, clsName, cls: null,
      allergies: al.list, prevAllergies: null, height: h != null && Number.isFinite(h) ? h : null, weight: w != null && Number.isFinite(w) ? w : null,
      family: null, sibNames: [], existingId: ex?.id ?? null, firstMeasure: false,
    };
    // クラス
    if (facKey && !facKey.startsWith("new:")) {
      const cs = inp.classes.filter((c) => c.facility_id === facKey);
      const hit = cs.find((c) => c.name === clsName)
        ?? (clsName ? cs.find((c) => clsName.includes(c.name) || c.name.includes(clsName)) : undefined)
        ?? (months != null && cs.length ? cs.find((c) => c.age_label === ageOfClass(months!)) : undefined);
      row.cls = hit ? { id: hit.id, name: hit.name } : { newName: clsName || "未設定" };
    } else row.cls = { newName: clsName || "未設定" };
    out.push(row);
    sibRaw.push({ row, sids: get(r, "sibling").split(/[/／、,\s]+/).map((s) => s.trim()).filter(Boolean) });
  });

  // ---- きょうだい（Union-Find）。キー＝施設|園児ID、根は辞書順で小さい方 ----
  const parent = new Map<string, string>();
  const find = (x: string): string => { let p = parent.get(x) ?? x; if (p !== x) { p = find(p); parent.set(x, p); } return p; };
  const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra === rb) return; if (ra < rb) parent.set(rb, ra); else parent.set(ra, rb); };
  const keyOf = (row: RRow) => existingKey(row.facKey, row.laboId);
  const csvKeys = new Set(out.filter((r) => r.laboId && r.facKey).map(keyOf));
  if (byLaboId) {
    for (const { row, sids } of sibRaw) {
      if (!row.laboId || !row.facKey) continue;
      for (const sid of sids) {
        const k = existingKey(row.facKey, sid);
        if (!csvKeys.has(k) && !exist.has(k)) row.warnings.push(`きょうだいの園児ID『${sid}』がCSVにも名簿にもありません`);
        union(keyOf(row), k);
      }
    }
  }
  // グループ（施設ごと）
  const groups = new Map<string, { rows: RRow[]; key: string | null }>();
  for (const { row, sids } of sibRaw) {
    if (!row.laboId || !row.facKey || row.errors.length) continue;
    let gk: string, labo: string | null;
    if (byLaboId) {
      const root = find(keyOf(row));
      const size = out.filter((o) => o.laboId && o.facKey && find(keyOf(o)) === root).length;
      const linked = size > 1 || sids.length > 0;
      labo = linked ? "fam-" + root.split("|")[1] : null;
      gk = linked ? `${row.facKey}|g|${root}` : `${row.facKey}|solo|${row.laboId}`;
    } else {
      const v = sids.join("/");
      labo = v || null;
      gk = v ? `${row.facKey}|g|${v}` : `${row.facKey}|solo|${row.laboId}`;
    }
    if (!groups.has(gk)) groups.set(gk, { rows: [], key: labo });
    groups.get(gk)!.rows.push(row);
  }
  // 既存の家族を引き継ぐ（招待コードと保護者のつながりを保つ）：メンバーの多い既存家族、なければ同じ家族IDの家族
  const claimed = new Set<string>();
  for (const [gk, g] of [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const fac = g.rows[0].facKey;
    const cnt = new Map<string, number>();
    for (const r of g.rows) {
      const fid = r.existingId ? inp.children.find((c) => c.id === r.existingId)?.family_id : null;
      if (fid) cnt.set(fid, (cnt.get(fid) ?? 0) + 1);
    }
    let pick: string | null = [...cnt.entries()].filter(([f]) => !claimed.has(f)).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
    if (!pick && g.key && !fac.startsWith("new:")) pick = inp.families.find((f) => f.facility_id === fac && f.labo_family_id === g.key && !claimed.has(f.id))?.id ?? null;
    if (pick) claimed.add(pick);
    for (const r of g.rows) {
      r.family = pick ? { familyId: pick } : { newKey: gk, laboFamilyId: g.key };
      r.sibNames = g.rows.filter((o) => o !== r).map((o) => o.name);
    }
  }

  // ---- 判定 ----
  const counts: Record<RKind, number> = { new: 0, update: 0, same: 0, error: 0, out: 0 };
  const alChanges: RosterResult["alChanges"] = [];
  for (const r of out) {
    if (r.errors.length) r.kind = "error";
    else if (r.type === "toddler") r.kind = "out";
    else if (!r.existingId) r.kind = "new";
    else {
      const ex = inp.children.find((c) => c.id === r.existingId)!;
      const ch = (label: string, cell: string) => { r.changes.push(label); r.changed.push(cell); };
      if (ex.name !== r.name) ch("名前", "name");
      if (!sameArr(ex.allergies ?? [], r.allergies)) { ch("アレルギー", "allergy"); r.prevAllergies = ex.allergies ?? []; }
      if (r.cls && ("newName" in r.cls || r.cls.id !== ex.class_id)) ch("クラス", "cls");
      if (r.height != null && Number(ex.height_cm) !== r.height) { ch("身長", "height"); if (ex.height_cm == null) r.firstMeasure = true; }
      if (r.weight != null && Number(ex.weight_kg) !== r.weight) { ch("体重", "weight"); if (ex.weight_kg == null) r.firstMeasure = true; }
      const fam = r.family;
      if (fam && ("familyId" in fam ? fam.familyId !== ex.family_id : ex.family_id != null)) ch("きょうだい", "sibling");
      if (ex.birth_date?.slice(0, 7) !== r.birth?.slice(0, 7)) ch("生年月", "birth");
      if ((ex.sex ?? "") !== r.sex && r.sex) ch("性別", "sex");
      if (!ex.active) ch("在園に戻す", "active");
      r.kind = r.changes.length ? "update" : "same";
      if (r.prevAllergies) alChanges.push({ name: r.name, from: r.prevAllergies, to: r.allergies });
    }
    counts[r.kind]++;
  }
  // ---- 今回のCSVにない園児（退園候補） ----
  const facilityIds = [...new Set(out.map((r) => r.facKey).filter((f) => f && !f.startsWith("new:")))];
  const csvIds = new Set(out.filter((r) => r.existingId).map((r) => r.existingId));
  const missing = inp.children
    .filter((c) => facilityIds.includes(c.facility_id) && c.active && !csvIds.has(c.id))
    .map((c) => ({ id: c.id, name: c.call_name || c.name, facility_id: c.facility_id }));
  return {
    rows: out, byLaboId, excludedOther, newFacs: [...newFacs.entries()].map(([laboId, name]) => ({ laboId, name })),
    facilityIds, missing, alChanges, counts,
  };
}
