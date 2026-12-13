"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type FacilityLookup = { ok: true; facility: { id: string; code: string; name: string }; staff: { id: string; name: string; role: string; locked: boolean }[] } | { ok: false; error: string };

/** 保育園ID（BF-xxxx）または献立Labo の園ID で園を探し、職員の一覧を返す */
export async function lookupFacility(code: string): Promise<FacilityLookup> {
  const c = code.trim().toUpperCase();
  if (!c) return { ok: false, error: "保育園IDを入力してください" };
  if (!/^[A-Z0-9-]{2,20}$/.test(c)) return { ok: false, error: "保育園IDは英数字とハイフンで入力してください" };
  const db = createAdminClient();
  const { data: fac } = await db.from("facilities").select("id,code,name").or(`code.eq.${c},labo_id.eq.${c}`).maybeSingle();
  if (!fac) return { ok: false, error: "保育園IDが見つかりません。英字と数字（例：BF-0001）を確かめてください" };
  const { data: staff } = await db.from("staff_accounts").select("id,name,role,locked_until").eq("facility_id", fac.id).eq("active", true).order("role").order("created_at");
  const now = Date.now();
  return { ok: true, facility: fac, staff: (staff ?? []).map((s) => ({ id: s.id, name: s.name, role: s.role, locked: !!s.locked_until && new Date(s.locked_until).getTime() > now })) };
}

export type PinResult = { ok: true } | { ok: false; error: string; locked?: boolean };

/**
 * PIN を確かめ、合っていればその職員のセッションを発行する。
 * 職員ごとに Supabase の認証ユーザー（メールは使わない内部アドレス）を1つ持ち、マジックリンクのトークンをサーバー内で検証してログインさせる。
 */
export async function loginWithPin(staffId: string, pin: string): Promise<PinResult> {
  if (!/^\d{4}$/.test(pin)) return { ok: false, error: "PIN は4桁の数字です" };
  const db = createAdminClient();
  const { data: res, error } = await db.rpc("verify_staff_pin", { p_staff: staffId, p_pin: pin });
  if (error) return { ok: false, error: "ログインできませんでした。時間をおいてもう一度お試しください" };
  if (res === "locked") return { ok: false, locked: true, error: "5回まちがえたため、しばらく入力できません（15分間）。園長にPINを確認してください" };
  if (res !== "ok") return { ok: false, error: "PINがちがいます" };

  const { data: staff } = await db.from("staff_accounts").select("id,user_id,facility_id,facilities(code)").eq("id", staffId).single();
  if (!staff) return { ok: false, error: "職員が見つかりません" };
  const email = `staff-${staff.id}@staff.ouchigohan.invalid`;
  let userId = staff.user_id as string | null;
  if (!userId) {
    const { data: created, error: ce } = await db.auth.admin.createUser({ email, email_confirm: true, app_metadata: { role: "staff", staff_id: staff.id } });
    if (ce || !created.user) return { ok: false, error: "ログインの準備に失敗しました" };
    userId = created.user.id;
    await db.from("staff_accounts").update({ user_id: userId }).eq("id", staff.id);
  }
  const { data: link, error: le } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (le || !link.properties?.hashed_token) return { ok: false, error: "ログインに失敗しました" };
  const supabase = await createClient();
  const { error: ve } = await supabase.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "magiclink" });
  if (ve) return { ok: false, error: "ログインに失敗しました" };
  await supabase.from("events").insert({ type: "staff_login", surface: "staff", user_id: userId, facility_id: staff.facility_id, staff_id: staff.id, params: { facility: (staff.facilities as unknown as { code: string } | null)?.code } });
  return { ok: true };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
