"use server";
import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/roles";
import { logEvent } from "@/lib/events";
import { STL } from "../constants";
import { linkFoodMaster } from "../server";

export type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const newPin = () => String(randomInt(0, 10000)).padStart(4, "0");
const done = () => revalidatePath("/admin", "layout");

/** 次に発番される保育園ID（表示用） */
export async function peekCode(): Promise<string> {
  await requireAdmin();
  const db = await createClient();
  const { data } = await db.rpc("peek_facility_code");
  return (data as string) ?? "";
}

/** 献立Labo の園ID が他の施設と重なっていないか */
async function laboTaken(labo: string, exceptId?: string) {
  if (!labo) return false;
  const db = await createClient();
  const { data } = await db.from("facilities").select("id,labo_id").ilike("labo_id", labo);
  return (data ?? []).some((f) => f.id !== exceptId && (f.labo_id ?? "").toUpperCase() === labo);
}

export async function createFacility(input: { name: string; area: string; labo: string; principal: string; status: string }):
  Promise<Res<{ id: string; code: string; pin?: string; principal?: string }>> {
  await requireAdmin();
  const name = input.name.trim();
  const labo = input.labo.trim().toUpperCase();
  const principal = input.principal.trim();
  const status = input.status in STL ? input.status : "ready";
  if (!name) return { ok: false, error: "保育園名を入れてください" };
  if (await laboTaken(labo)) return { ok: false, error: "この献立Laboの園IDはほかの保育園に登録されています" };
  const db = await createClient();
  const { data: same } = await db.from("facilities").select("id").eq("name", name);
  if (same?.length) return { ok: false, error: "同じ名前の保育園がすでにあります" };
  const { data: fac, error } = await db.from("facilities")
    .insert({ name, area: input.area.trim(), status, labo_id: labo || null }).select("id,code").single();
  if (error || !fac) return { ok: false, error: "登録できませんでした：" + (error?.message ?? "") };
  await logEvent("fac_issue", "admin", { facility: fac.id, code: fac.code }, { facility_id: fac.id });
  await linkFoodMaster(db, fac.id, labo || null);
  let pin: string | undefined;
  if (principal) {
    const r = await createPrincipal(fac.id, principal, false);
    if (r.ok) pin = r.pin;
  }
  done();
  return { ok: true, id: fac.id, code: fac.code, pin, principal: pin ? principal : undefined };
}

export async function saveLabo(facilityId: string, raw: string): Promise<Res> {
  await requireAdmin();
  const labo = raw.trim().toUpperCase();
  if (await laboTaken(labo, facilityId)) return { ok: false, error: "この献立Laboの園IDはほかの保育園に登録されています" };
  const db = await createClient();
  const { error } = await db.from("facilities").update({ labo_id: labo || null }).eq("id", facilityId);
  if (error) return { ok: false, error: "保存できませんでした" };
  await linkFoodMaster(db, facilityId, labo || null);
  done();
  return { ok: true };
}

export async function setFacilityStatus(facilityId: string, status: string): Promise<Res> {
  await requireAdmin();
  if (!(status in STL)) return { ok: false, error: "状況の値が正しくありません" };
  const db = await createClient();
  const { error } = await db.from("facilities").update({ status }).eq("id", facilityId);
  if (error) return { ok: false, error: "変更できませんでした" };
  done();
  return { ok: true };
}

async function codeOf(facilityId: string) {
  const db = await createClient();
  const { data } = await db.from("facilities").select("code").eq("id", facilityId).single();
  return data?.code as string | undefined;
}

/** 園長アカウントを作る。PIN は戻り値で1回だけ返す */
export async function createPrincipal(facilityId: string, rawName: string, revalidate = true): Promise<Res<{ pin: string }>> {
  await requireAdmin();
  const name = rawName.trim();
  if (!name) return { ok: false, error: "園長の名前を入れてください" };
  if (name.length > 20) return { ok: false, error: "名前は20文字までにしてください" };
  const pin = newPin();
  const db = await createClient();
  const { error } = await db.rpc("add_staff", { p_name: name, p_role: "admin", p_pin: pin, p_facility: facilityId });
  if (error) return { ok: false, error: "園長のアカウントを作れませんでした" };
  await logEvent("staff_account", "admin", { facility: await codeOf(facilityId), action: "admin_new" }, { facility_id: facilityId });
  if (revalidate) done();
  return { ok: true, pin };
}

export async function resetPrincipalPin(staffId: string): Promise<Res<{ pin: string }>> {
  await requireAdmin();
  const db = await createClient();
  const { data: st } = await db.from("staff_accounts").select("id,facility_id,role").eq("id", staffId).single();
  if (!st) return { ok: false, error: "アカウントが見つかりません" };
  const pin = newPin();
  const { error } = await db.rpc("set_staff_pin", { p_staff: staffId, p_pin: pin });
  if (error) return { ok: false, error: "PINを再発行できませんでした" };
  await logEvent("staff_account", "admin", { facility: await codeOf(st.facility_id), action: "admin_pin_reset" }, { facility_id: st.facility_id });
  done();
  return { ok: true, pin };
}
