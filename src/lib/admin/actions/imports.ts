"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/roles";
import { logEvent } from "@/lib/events";
import { todayJST } from "@/lib/dates";
import { parseCSV } from "../csv/parse";
import { analyzeRoster, type RosterResult, type RChild, type RClass, type RFamily } from "../csv/roster";
import { analyzeMenu, toMenuItems, type MenuResult } from "../csv/menu";
import { analyzeFoodMaster, type MasterResult } from "../csv/foodcheck";
import { fiscalAge } from "../csv/dates";
import { fetchAll, loadFacilities } from "../load";
import { createFamily, ensureFacility } from "../server";
import type { Res } from "./facilities";

const done = () => revalidatePath("/admin", "layout");

async function rosterState() {
  const db = await createClient();
  const [facilities, classes, families, children] = await Promise.all([
    loadFacilities(db),
    fetchAll<RClass>((a, b) => db.from("classes").select("id,facility_id,name,age_label").order("id").range(a, b)),
    fetchAll<RFamily>((a, b) => db.from("families").select("id,facility_id,labo_family_id").order("id").range(a, b)),
    fetchAll<RChild>((a, b) => db.from("children").select("id,facility_id,labo_child_id,name,call_name,sex,birth_date,allergies,height_cm,weight_kg,class_id,family_id,active").order("id").range(a, b)),
  ]);
  return { db, facilities, classes, families, children };
}

function rosterAnalyze(text: string, map: Record<string, number>, targetFacilityId: string, s: Awaited<ReturnType<typeof rosterState>>) {
  const all = parseCSV(text);
  return analyzeRoster({ rows: all.slice(1), map, targetFacilityId, today: todayJST(), facilities: s.facilities, classes: s.classes, families: s.families, children: s.children });
}

/** 内容を確認（DB は変えない） */
export async function previewRoster(text: string, map: Record<string, number>, targetFacilityId: string): Promise<RosterResult> {
  await requireAdmin();
  return rosterAnalyze(text, map, targetFacilityId, await rosterState());
}

/** 取り込む。サーバーでもう一度解析してから反映する */
export async function commitRoster(input: { text: string; map: Record<string, number>; targetFacilityId: string; fileName: string; retire: boolean; confirmAl: boolean }):
  Promise<Res<{ n: { new: number; update: number; retire: number; out: number }; facilities: string[]; names: string[] }>> {
  const me = await requireAdmin();
  const s = await rosterState();
  const r = rosterAnalyze(input.text, input.map, input.targetFacilityId, s);
  if (r.alChanges.length && !input.confirmAl) return { ok: false, error: "アレルギーの変更を確認してください" };
  if (r.counts.new + r.counts.update + r.counts.same === 0) return { ok: false, error: "取り込める行がありません" };
  const db = s.db;
  try {
    // 1) 未登録の施設
    const facMap = new Map<string, string>();
    for (const nf of r.newFacs) facMap.set(`new:${nf.laboId}`, (await ensureFacility(db, nf.laboId, nf.name)).id);
    const facOf = (k: string) => facMap.get(k) ?? k;
    const rows = r.rows.filter((x) => x.kind === "new" || x.kind === "update" || x.kind === "same");
    // 2) クラス
    const clsMap = new Map<string, string>();
    for (const row of rows) {
      if (!row.cls || !("newName" in row.cls)) continue;
      const newName = row.cls.newName;
      const fid = facOf(row.facKey), key = `${fid}|${newName}`;
      if (clsMap.has(key)) continue;
      const ex = s.classes.find((c) => c.facility_id === fid && c.name === newName.trim());
      if (ex) { clsMap.set(key, ex.id); continue; }
      // クラス名に「N歳」があればそれ。なければ、そのクラスに入る子の年度はじめの年齢でいちばん多いもの
      const named = newName.normalize("NFKC").match(/(\d)\s*[歳才]/)?.[1];
      const ages = rows.filter((x) => x.cls && "newName" in x.cls && x.cls.newName === newName && facOf(x.facKey) === fid && x.birth).map((x) => fiscalAge(x.birth!.slice(0, 7), todayJST())) // 生年月だけなので月で数える;
      const top = ages.length ? [...new Set(ages)].sort((p, q) => ages.filter((v) => v === q).length - ages.filter((v) => v === p).length || p - q)[0] : null;
      const age = named ?? (top != null && top <= 5 ? String(top) : undefined);
      const sort = s.classes.filter((c) => c.facility_id === fid).length + clsMap.size;
      const { data, error } = await db.from("classes").insert({ facility_id: fid, name: newName, age_label: age ? `${age}歳` : "", sort }).select("id").single();
      if (error || !data) throw new Error("クラスを作れませんでした：" + error?.message);
      clsMap.set(key, data.id);
    }
    // 3) 家族
    const famMap = new Map<string, string>();
    for (const row of rows) {
      const f = row.family;
      if (!f || "familyId" in f || famMap.has(f.newKey)) continue;
      famMap.set(f.newKey, await createFamily(db, facOf(row.facKey), f.laboFamilyId, ""));
    }
    // 4) 園児
    const perFac = new Map<string, { new: number; update: number; retire: number; out: number }>();
    const bump = (fid: string, k: "new" | "update" | "retire" | "out") => { if (!perFac.has(fid)) perFac.set(fid, { new: 0, update: 0, retire: 0, out: 0 }); perFac.get(fid)![k]++; };
    for (const row of r.rows.filter((x) => x.kind === "out")) bump(facOf(row.facKey), "out");
    const now = new Date().toISOString();
    for (const row of rows) {
      const fid = facOf(row.facKey);
      const ex = row.existingId ? s.children.find((c) => c.id === row.existingId) : null;
      const cls = row.cls ? ("id" in row.cls ? row.cls.id : clsMap.get(`${fid}|${row.cls.newName}`)) : null;
      const fam = row.family ? ("familyId" in row.family ? row.family.familyId : famMap.get(row.family.newKey)) : null;
      const v: Record<string, unknown> = {
        facility_id: fid, labo_child_id: row.laboId, name: row.name, sex: row.sex || null, birth_date: row.birth, age_label: row.ageLabel,
        type: row.type, stage: row.type === "baby" ? row.stage : null, allergies: row.allergies, class_id: cls ?? null, family_id: fam ?? null,
        active: true, updated_at: now,
      };
      if (row.height != null) v.height_cm = row.height;
      if (row.weight != null) v.weight_kg = row.weight;
      if (row.height != null || row.weight != null) v.measured_on = todayJST();
      if (ex) {
        const { error } = await db.from("children").update(v).eq("id", ex.id);
        if (error) throw new Error(`${row.line}行目：${error.message}`);
        if (row.kind === "update") bump(fid, "update");
      } else {
        v.call_name = row.name;
        v.home_stage = row.type === "baby" ? row.stage : null;
        const { error } = await db.from("children").insert(v);
        if (error) throw new Error(`${row.line}行目：${error.message}`);
        bump(fid, "new");
      }
    }
    // 5) 退園
    if (input.retire && r.missing.length) {
      const { error } = await db.from("children").update({ active: false, updated_at: now }).in("id", r.missing.map((m) => m.id));
      if (error) throw new Error(error.message);
      for (const m of r.missing) bump(m.facility_id, "retire");
    }
    // 6) 履歴・計測
    for (const [fid, n] of perFac) {
      await db.from("roster_imports").insert({ facility_id: fid, file_name: input.fileName, source: "csv", new_count: n.new, update_count: n.update,
        retire_count: n.retire, out_count: n.out, operator_id: me.userId });
      await logEvent("roster_import", "admin", { facility: fid, new: n.new, update: n.update, retire: n.retire }, { facility_id: fid });
    }
    done();
    const tot = { new: 0, update: 0, retire: 0, out: 0 };
    for (const n of perFac.values()) { tot.new += n.new; tot.update += n.update; tot.retire += n.retire; tot.out += n.out; }
    const { data: fs } = await db.from("facilities").select("id,name").in("id", [...perFac.keys()]);
    return { ok: true, n: tot, facilities: [...perFac.keys()], names: [...perFac.keys()].map((id) => fs?.find((f) => f.id === id)?.name ?? "—") };
  } catch (e) {
    done();
    return { ok: false, error: "取り込みの途中で止まりました：" + (e as Error).message };
  }
}

async function menuState() {
  const db = await createClient();
  const facilities = await loadFacilities(db);
  const imported = await fetchAll<{ facility_id: string; year_month: string }>((a, b) => db.from("menu_imports").select("facility_id,year_month").order("id").range(a, b));
  const days = await fetchAll<{ facility_id: string; served_on: string }>((a, b) => db.from("admin_menu_days").select("facility_id,served_on").order("facility_id").order("served_on").range(a, b));
  const ym = new Set([...imported.map((x) => `${x.facility_id}|${x.year_month}`), ...days.map((d) => `${d.facility_id}|${d.served_on.slice(0, 7)}`)]);
  return { db, facilities, imported: [...ym].map((k) => { const [facility_id, y] = k.split("|"); return { facility_id, ym: y }; }) };
}

export async function previewMenu(text: string): Promise<MenuResult> {
  await requireAdmin();
  const s = await menuState();
  const all = parseCSV(text);
  return analyzeMenu(all[0] ?? [], all.slice(1), s.facilities, s.imported);
}

export async function commitMenu(input: { text: string; fileName: string }): Promise<Res<{ facilities: { id: string; name: string; months: string[] }[] }>> {
  const me = await requireAdmin();
  const s = await menuState();
  const all = parseCSV(input.text);
  const r = analyzeMenu(all[0] ?? [], all.slice(1), s.facilities, s.imported);
  if (r.missingCols.length || !r.items.length) return { ok: false, error: "取り込める献立がありません" };
  const db = s.db;
  const out: { id: string; name: string; months: string[] }[] = [];
  try {
    for (const f of r.facs) {
      const fac = await ensureFacility(db, f.laboId, f.name);
      for (const ym of f.months) {
        const [y, m] = ym.split("-").map(Number);
        const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
        // 施設×月で置き換え
        const del = await db.from("menu_items").delete().eq("facility_id", fac.id).gte("served_on", `${ym}-01`).lte("served_on", end);
        if (del.error) throw new Error(del.error.message);
        const { data: imp, error } = await db.from("menu_imports")
          .upsert({ facility_id: fac.id, year_month: ym, file_name: input.fileName, imported_at: new Date().toISOString(), imported_by: me.userId }, { onConflict: "facility_id,year_month" })
          .select("id").single();
        if (error || !imp) throw new Error("取り込み履歴を保存できませんでした：" + error?.message);
        const items = toMenuItems(r.items.filter((it) => it.laboFac === f.laboId && it.date.startsWith(ym)), fac.id)
          .map(({ id: _id, ...rest }) => ({ ...rest, menu_import_id: imp.id })); // eslint-disable-line @typescript-eslint/no-unused-vars
        for (let i = 0; i < items.length; i += 500) {
          const ins = await db.from("menu_items").insert(items.slice(i, i + 500));
          if (ins.error) throw new Error(ins.error.message);
        }
      }
      const rows = r.items.filter((it) => it.laboFac === f.laboId).length;
      await logEvent("menu_import", "admin", { facility: fac.id, rows, months: f.months.join("・") }, { facility_id: fac.id });
      out.push({ id: fac.id, name: fac.name, months: f.months });
    }
    done();
    return { ok: true, facilities: out };
  } catch (e) {
    done();
    return { ok: false, error: "取り込みの途中で止まりました：" + (e as Error).message };
  }
}

// ============ 食材チェックの食材マスタ ============

async function foodMasterAnalyze(text: string) {
  const db = await createClient();
  const facilities = await loadFacilities(db);
  const all = parseCSV(text);
  return { db, facilities, r: analyzeFoodMaster(all[0] ?? [], all.slice(1), facilities.map((f) => ({ id: f.id, labo_id: f.labo_id }))) };
}

export async function previewFoodMaster(text: string): Promise<MasterResult> {
  await requireAdmin();
  return (await foodMasterAnalyze(text)).r;
}

/**
 * 取り込む。マスタ（献立Labo の施設ID）ごとに置き換え、links で選んだ保育園がそのマスタを使うようにする。
 * 記録（food_checks）は食材IDで持つので、置き換えても消えない。
 */
export async function commitFoodMaster(input: { text: string; fileName: string; links: Record<string, string[]> }): Promise<Res<{ masters: { laboId: string; name: string; count: number; facilities: number }[] }>> {
  const me = await requireAdmin();
  const { db, facilities, r } = await foodMasterAnalyze(input.text);
  if (r.missingCols.length || !r.foods.length) return { ok: false, error: "取り込める食材がありません" };
  const out: { laboId: string; name: string; count: number; facilities: number }[] = [];
  try {
    const now = new Date().toISOString();
    for (const m of r.masters) {
      const rows = r.foods.filter((f) => f.laboFac === m.laboId).map((f) => ({
        labo_facility_id: f.laboFac, labo_facility_name: m.name, labo_food_id: f.id, name: f.name, stage: f.stage, food_group: f.group, sort: f.sort, imported_at: now,
      }));
      // 園で無効にした食材・追加した食材は取り込み直しても残す。
      // 先に上書き（upsert）してから、今回のCSVにない古い行を消す（途中で止まってもマスタが空にならない）
      const { data: kept, error: ke } = await db.from("food_check_foods").select("stage,labo_food_id,enabled,added").eq("labo_facility_id", m.laboId).or("enabled.eq.false,added.eq.true");
      if (ke) throw new Error(ke.message);
      const key = (st: string, id: string) => `${st}|${id}`;
      const off = new Set((kept ?? []).filter((k) => !k.enabled).map((k) => key(k.stage, k.labo_food_id)));
      const added = new Set((kept ?? []).filter((k) => k.added).map((k) => key(k.stage, k.labo_food_id)));
      const up = rows.filter((x) => !added.has(key(x.stage, x.labo_food_id))).map((x) => ({ ...x, enabled: !off.has(key(x.stage, x.labo_food_id)), added: false }));
      for (let i = 0; i < up.length; i += 500) {
        const ins = await db.from("food_check_foods").upsert(up.slice(i, i + 500), { onConflict: "labo_facility_id,stage,labo_food_id" });
        if (ins.error) throw new Error(ins.error.message);
      }
      const del = await db.from("food_check_foods").delete().eq("labo_facility_id", m.laboId).eq("added", false).lt("imported_at", now);
      if (del.error) throw new Error(del.error.message);
      const ids = (input.links[m.laboId] ?? []).filter((id) => facilities.some((f) => f.id === id));
      if (ids.length) {
        const up = await db.from("facilities").update({ food_master: m.laboId }).in("id", ids);
        if (up.error) throw new Error(up.error.message);
      }
      await db.from("food_check_imports").insert({ labo_facility_id: m.laboId, labo_facility_name: m.name, file_name: input.fileName, food_count: rows.length, imported_by: me.userId });
      await logEvent("food_master_import", "admin", { master: m.laboId, foods: rows.length, facilities: ids.length }, {});
      out.push({ laboId: m.laboId, name: m.name, count: rows.length, facilities: ids.length });
    }
    done();
    return { ok: true, masters: out };
  } catch (e) {
    done();
    return { ok: false, error: "取り込みの途中で止まりました：" + (e as Error).message };
  }
}

/** 保育園が使う食材マスタを変える（空ならその園では食材チェックを出さない） */
export async function setFoodMaster(facilityId: string, laboId: string | null): Promise<Res<object>> {
  await requireAdmin();
  const db = await createClient();
  const { error } = await db.from("facilities").update({ food_master: laboId || null }).eq("id", facilityId);
  done();
  return error ? { ok: false, error: "保存できませんでした" } : { ok: true };
}

/** クラスの年齢（0歳〜5歳、空=わからない）を変える。0歳クラスが食材チェックの対象 */
export async function setClassAge(classId: string, age: string): Promise<Res<object>> {
  await requireAdmin();
  if (age && !/^[0-5]歳$/.test(age)) return { ok: false, error: "年齢を選んでください" };
  const db = await createClient();
  const { error } = await db.from("classes").update({ age_label: age }).eq("id", classId);
  done();
  return error ? { ok: false, error: "保存できませんでした" } : { ok: true };
}
