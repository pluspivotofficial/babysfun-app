import "server-only";
import { randomInt } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { logEvent } from "@/lib/events";

const INVITE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 紛らわしい I・O・0・1 を除く
/** 推測できない招待コード XXXX-XXXX */
export function newInviteCode(): string {
  let s = "";
  for (let i = 0; i < 8; i++) { s += INVITE_CHARS[randomInt(0, INVITE_CHARS.length)]; if (i === 3) s += "-"; }
  return s;
}

/** 名前の苗字（「田中 ゆい」→「田中」）。苗字なしなら空 */
export const lastNameOf = (name: string) => (/[\s　]/.test(name.trim()) ? name.trim().split(/[\s　]+/)[0] : "");

export async function createFamily(db: SupabaseClient, facilityId: string, laboFamilyId: string | null, lastName: string): Promise<string> {
  for (let i = 0; i < 5; i++) {
    const { data, error } = await db.from("families")
      .insert({ facility_id: facilityId, labo_family_id: laboFamilyId, last_name: lastName, invite_code: newInviteCode() }).select("id").single();
    if (data) return data.id as string;
    if (error && !/invite_code/.test(error.message)) throw new Error(error.message);
  }
  throw new Error("招待コードを作れませんでした");
}

/**
 * 「兄弟」欄の値から家族を決める。値があれば同じ値の家族（なければ作る）、空欄なら1人で1家族
 * （いまの家族にほかの子がいなければそのまま、いれば新しい家族を作る）。
 */
export async function resolveFamily(db: SupabaseClient, o: { facilityId: string; value: string; childId: string | null; currentFamilyId: string | null; name: string }): Promise<string> {
  const v = o.value.trim();
  if (v) {
    const { data } = await db.from("families").select("id").eq("facility_id", o.facilityId).eq("labo_family_id", v).limit(1);
    if (data?.length) return data[0].id as string;
    return createFamily(db, o.facilityId, v, lastNameOf(o.name));
  }
  if (o.currentFamilyId) {
    const { data: others } = await db.from("children").select("id").eq("family_id", o.currentFamilyId).neq("id", o.childId ?? "").eq("active", true);
    if (!others?.length) {
      await db.from("families").update({ labo_family_id: null }).eq("id", o.currentFamilyId);
      return o.currentFamilyId;
    }
  }
  return createFamily(db, o.facilityId, null, lastNameOf(o.name));
}

/** CSV に出てきた未登録の施設を登録する（§5.8） */
export async function ensureFacility(db: SupabaseClient, laboId: string, csvName: string): Promise<{ id: string; code: string; name: string }> {
  const lab = laboId.toUpperCase();
  const { data: ex } = await db.from("facilities").select("id,code,name,labo_id").ilike("labo_id", lab);
  const hit = (ex ?? []).find((f) => (f.labo_id ?? "").toUpperCase() === lab);
  if (hit) return hit;
  let name = csvName.trim() || `献立Labo 施設${lab}`;
  const { data: same } = await db.from("facilities").select("id").eq("name", name);
  if (same?.length) name = `${name}（${lab}）`;
  const { data, error } = await db.from("facilities").insert({ name, area: "", status: "ready", labo_id: lab }).select("id,code,name").single();
  if (error || !data) throw new Error("施設を登録できませんでした：" + (error?.message ?? ""));
  await logEvent("fac_issue", "admin", { facility: data.id, code: data.code, from: "csv" }, { facility_id: data.id });
  await linkFoodMaster(db, data.id, lab);
  return data;
}

/** 献立Labo の施設IDと同じ食材マスタがあり、まだ食材マスタを使っていない保育園なら、つなぐ */
export async function linkFoodMaster(db: SupabaseClient, facilityId: string, laboId: string | null) {
  if (!laboId) return;
  const { data: m } = await db.from("food_check_foods").select("labo_facility_id").ilike("labo_facility_id", laboId).limit(1);
  if (!m?.length) return;
  await db.from("facilities").update({ food_master: m[0].labo_facility_id }).eq("id", facilityId).is("food_master", null);
}
