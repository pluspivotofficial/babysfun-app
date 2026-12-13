"use server";
import { createClient } from "@/lib/supabase/server";

/** メール＋パスワードでログインし、app_admins に入っているかを確かめる */
export async function adminLogin(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const e = email.trim();
  if (!e || !password) return { ok: false, error: "メールアドレスとパスワードを入れてください" };
  const db = await createClient();
  const { data, error } = await db.auth.signInWithPassword({ email: e, password });
  if (error || !data.user) return { ok: false, error: "メールアドレスかパスワードがちがいます" };
  const { data: admin } = await db.from("app_admins").select("user_id").eq("user_id", data.user.id).maybeSingle();
  if (!admin) {
    await db.auth.signOut();
    return { ok: false, error: "管理者として登録されていません" };
  }
  return { ok: true };
}

export async function adminLogout() {
  const db = await createClient();
  await db.auth.signOut();
}
