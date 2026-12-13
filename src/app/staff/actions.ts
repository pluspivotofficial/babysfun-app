"use server";
import { randomInt } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { getRole } from "@/lib/auth/roles";

type Res = { ok: true; pin?: string; id?: string } | { ok: false; error: string };

const newPin = () => String(randomInt(0, 10000)).padStart(4, "0");

async function director() {
  const r = await getRole();
  if (r?.kind !== "staff" || r.staff.role !== "admin") return null;
  return r.staff;
}

async function log(action: string, me: { id: string; facility_id: string }) {
  const db = await createClient();
  const { data: fac } = await db.from("facilities").select("code").eq("id", me.facility_id).single();
  const { data: { user } } = await db.auth.getUser();
  await db.from("events").insert({ type: "staff_account", surface: "staff", user_id: user?.id, facility_id: me.facility_id, staff_id: me.id, params: { facility: fac?.code, action } });
}

/** 園長が保育士を追加し、PIN を発行する（PIN は戻り値で1回だけ渡す） */
export async function addStaff(name: string): Promise<Res> {
  const me = await director();
  if (!me) return { ok: false, error: "園長だけが職員を追加できます" };
  const n = name.trim();
  if (!n) return { ok: false, error: "名前を入れてください" };
  if (n.length > 20) return { ok: false, error: "名前は20文字までにしてください" };
  const db = await createClient();
  const { data: same } = await db.from("staff_accounts").select("id").eq("facility_id", me.facility_id).eq("active", true).eq("name", n);
  if (same && same.length) return { ok: false, error: "同じ名前の方がいます。区別できる名前にしてください（例：たなか A）" };
  const pin = newPin();
  const { data, error } = await db.rpc("add_staff", { p_name: n, p_role: "staff", p_pin: pin });
  if (error) return { ok: false, error: "追加できませんでした" };
  await log("add", me);
  return { ok: true, pin, id: data as string };
}

export async function resetPin(staffId: string): Promise<Res> {
  const me = await director();
  if (!me) return { ok: false, error: "園長だけがPINを再発行できます" };
  const pin = newPin();
  const db = await createClient();
  const { error } = await db.rpc("set_staff_pin", { p_staff: staffId, p_pin: pin });
  if (error) return { ok: false, error: "再発行できませんでした" };
  await log("pin_reset", me);
  return { ok: true, pin };
}

export async function setStaffActive(staffId: string, active: boolean): Promise<Res> {
  const me = await director();
  if (!me) return { ok: false, error: "園長だけが変更できます" };
  if (staffId === me.id && !active) return { ok: false, error: "自分自身は停止できません" };
  const db = await createClient();
  const { data, error } = await db.from("staff_accounts").update({ active }).eq("id", staffId).eq("facility_id", me.facility_id).select("id");
  if (error || !data?.length) return { ok: false, error: "変更できませんでした" };
  await log(active ? "restart" : "stop", me);
  return { ok: true };
}
