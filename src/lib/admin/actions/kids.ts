"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/roles";
import { logEvent } from "@/lib/events";
import { todayJST } from "@/lib/dates";
import { typeFromMonths } from "@/lib/domain/age";
import { parseAl } from "../csv/allergy";
import { ageLabelOf, monthsBetween, parseMonth } from "../csv/dates";
import { createFamily, lastNameOf, newInviteCode, resolveFamily } from "../server";
import type { Res } from "./facilities";

const done = () => revalidatePath("/admin", "layout");

async function history(facilityId: string, file: string, n: { new?: number; update?: number; retire?: number }, userId: string) {
  const db = await createClient();
  await db.from("roster_imports").insert({ facility_id: facilityId, file_name: file, source: "manual", new_count: n.new ?? 0,
    update_count: n.update ?? 0, retire_count: n.retire ?? 0, operator_id: userId });
}

export async function addChild(input: { facilityId: string; name: string; classId: string; birth: string; sibling: string; allergy: string }): Promise<Res<{ id: string }>> {
  const me = await requireAdmin();
  const name = input.name.trim();
  if (!name) return { ok: false, error: "名前を入れてください" };
  if (/[\s　]/.test(name)) return { ok: false, error: "名前は苗字なしで入れてください" };
  const ym = parseMonth(input.birth);
  if (!ym) return { ok: false, error: "生年月を読めません（例：2025/04）" };
  const al = parseAl(input.allergy);
  if (al.bad.length) return { ok: false, error: `『${al.bad.join("・")}』はアレルギーの品目一覧にありません` };
  const months = monthsBetween(ym, todayJST());
  if (months < 0) return { ok: false, error: "生年月が未来になっています" };
  const t = typeFromMonths(months);
  if (t.type === "toddler") return { ok: false, error: "3歳以上はアプリの対象外です（0〜2歳児が対象）" };
  const db = await createClient();
  const familyId = await resolveFamily(db, { facilityId: input.facilityId, value: input.sibling, childId: null, currentFamilyId: null, name });
  const { data: last } = await db.from("children").select("sort").eq("facility_id", input.facilityId).order("sort", { ascending: false }).limit(1);
  const { data, error } = await db.from("children").insert({
    facility_id: input.facilityId, class_id: input.classId || null, family_id: familyId, name, call_name: name,
    birth_date: `${ym}-01`, age_label: ageLabelOf(months), type: t.type, stage: t.type === "baby" ? t.stage : null,
    home_stage: t.type === "baby" ? t.stage : null, allergies: al.list, active: true, sort: (last?.[0]?.sort ?? 0) + 1,
  }).select("id").single();
  if (error || !data) return { ok: false, error: "追加できませんでした：" + (error?.message ?? "") };
  await history(input.facilityId, `管理画面で追加（${name}）`, { new: 1 }, me.userId);
  await logEvent("child_edit", "admin", { child: data.id, fields: "追加" }, { facility_id: input.facilityId, family_id: familyId });
  done();
  return { ok: true, id: data.id };
}

const num = (s: string) => (s.trim() === "" ? null : Number(s.trim()));

export async function editChild(input: { id: string; classId: string; height: string; weight: string; sibling: string; allergy: string; confirmed: boolean }): Promise<Res<{ fields: string }>> {
  const me = await requireAdmin();
  const db = await createClient();
  const { data: c } = await db.from("children").select("id,facility_id,name,call_name,class_id,family_id,allergies,height_cm,weight_kg,families(labo_family_id)").eq("id", input.id).single();
  if (!c) return { ok: false, error: "園児が見つかりません" };
  const al = parseAl(input.allergy, c.allergies ?? []);
  if (al.bad.length) return { ok: false, error: `『${al.bad.join("・")}』はアレルギーの品目一覧にありません` };
  const alChanged = al.list.join("・") !== (c.allergies ?? []).join("・");
  if (alChanged && !input.confirmed) return { ok: false, error: "アレルギーを変えるときは、確認のチェックを入れてください" };
  const h = num(input.height), w = num(input.weight);
  if (h != null && (!Number.isFinite(h) || h < 40 || h > 130)) return { ok: false, error: "身長が範囲外です（40〜130cm）" };
  if (w != null && (!Number.isFinite(w) || w < 2 || w > 35)) return { ok: false, error: "体重が範囲外です（2〜35kg）" };
  const fam = c.families as unknown as { labo_family_id: string | null } | null;
  const upd: Record<string, unknown> = {};
  const fields: string[] = [];
  if ((input.classId || null) !== c.class_id) { upd.class_id = input.classId || null; fields.push("クラス"); }
  if (h !== (c.height_cm == null ? null : Number(c.height_cm))) { upd.height_cm = h; fields.push("身長"); }
  if (w !== (c.weight_kg == null ? null : Number(c.weight_kg))) { upd.weight_kg = w; fields.push("体重"); }
  const sib = input.sibling.trim();
  const curSib = c.family_id ? fam?.labo_family_id ?? "" : "";
  if (sib !== curSib) {
    upd.family_id = await resolveFamily(db, { facilityId: c.facility_id, value: sib, childId: c.id, currentFamilyId: c.family_id, name: c.name });
    fields.push("兄弟");
  }
  if (alChanged) { upd.allergies = al.list; fields.push("アレルギー"); }
  if (!fields.length) return { ok: false, error: "変更はありません" };
  if (upd.height_cm !== undefined || upd.weight_kg !== undefined) upd.measured_on = todayJST();
  upd.updated_at = new Date().toISOString();
  const { error } = await db.from("children").update(upd).eq("id", c.id);
  if (error) return { ok: false, error: "保存できませんでした：" + error.message };
  await history(c.facility_id, `管理画面で編集（${c.call_name || c.name}）`, { update: 1 }, me.userId);
  await logEvent("child_edit", "admin", { child: c.id, fields: fields.join("・") }, { facility_id: c.facility_id });
  done();
  return { ok: true, fields: fields.join("・") };
}

export async function setChildActive(id: string, active: boolean): Promise<Res> {
  const me = await requireAdmin();
  const db = await createClient();
  const { data: c, error } = await db.from("children").update({ active, updated_at: new Date().toISOString() }).eq("id", id).select("id,facility_id,name,call_name").single();
  if (error || !c) return { ok: false, error: "変更できませんでした" };
  await history(c.facility_id, `管理画面で${active ? "在園に戻す" : "退園"}（${c.call_name || c.name}）`, active ? { update: 1 } : { retire: 1 }, me.userId);
  await logEvent("child_edit", "admin", { child: id, fields: active ? "在園に戻す" : "退園" }, { facility_id: c.facility_id });
  done();
  return { ok: true };
}

/** 招待コードを再発行する（古いコードは使えなくなる。すでにつながっている保護者はそのまま） */
export async function reissueInvite(familyId: string): Promise<Res<{ code: string }>> {
  await requireAdmin();
  const db = await createClient();
  for (let i = 0; i < 5; i++) {
    const code = newInviteCode();
    const { error } = await db.from("families").update({ invite_code: code }).eq("id", familyId);
    if (!error) { done(); return { ok: true, code }; }
  }
  return { ok: false, error: "再発行できませんでした" };
}

/** 家族（招待コード）がない子に、1人で1家族を作る */
export async function createSoloFamily(childId: string): Promise<Res> {
  await requireAdmin();
  const db = await createClient();
  const { data: c } = await db.from("children").select("id,facility_id,name,family_id").eq("id", childId).single();
  if (!c) return { ok: false, error: "園児が見つかりません" };
  if (c.family_id) return { ok: true };
  const fid = await createFamily(db, c.facility_id, null, lastNameOf(c.name));
  await db.from("children").update({ family_id: fid }).eq("id", c.id);
  done();
  return { ok: true };
}
