"use server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getRole } from "@/lib/auth/roles";

/** データ活用の同意の文面のバージョン（文面を変えたら上げる） */
const CONSENT_VERSION = "2026-12";

async function me() {
  const role = await getRole();
  if (role?.kind !== "parent") throw new Error("ログインが必要です");
  const supabase = await createClient();
  const familyId = role.familyIds[0];
  const { data } = await supabase.from("family_members").select("prefs,consent_at").eq("family_id", familyId).eq("user_id", role.userId).single();
  return { supabase, role, familyId, prefs: (data?.prefs ?? {}) as Record<string, unknown>, consentAt: data?.consent_at as string | null };
}

/** 保護者ごとの設定（family_members.prefs）を部分的に更新する：homeStyle, homeChoice, big など */
export async function savePrefs(patch: { homeStyle?: string | null; homeChoice?: string; big?: boolean }) {
  const { supabase, role, familyId, prefs } = await me();
  const next: Record<string, unknown> = { ...prefs };
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete next[k];
    else if (v !== undefined) next[k] = v;
  }
  if (typeof next.homeStyle === "string" && !["ab", "a", "b", "c"].includes(next.homeStyle)) next.homeStyle = "ab";
  const { error } = await supabase.from("family_members").update({ prefs: next }).eq("family_id", familyId).eq("user_id", role.userId);
  if (error) return { ok: false as const };
  revalidatePath("/app", "layout");
  return { ok: true as const };
}

/** データ活用の同意・取り消し。日時と文面のバージョンを残す */
export async function setConsent(agree: boolean) {
  const { supabase, role, familyId, prefs } = await me();
  const now = new Date().toISOString();
  const log = Array.isArray(prefs.consentLog) ? (prefs.consentLog as unknown[]).slice(-19) : [];
  const nextPrefs = { ...prefs, consentVersion: CONSENT_VERSION, consentLog: [...log, { at: now, agree, version: CONSENT_VERSION }], ...(agree ? {} : { consentWithdrawnAt: now }) };
  const { error } = await supabase.from("family_members").update({ consent_at: agree ? now : null, prefs: nextPrefs }).eq("family_id", familyId).eq("user_id", role.userId);
  if (error) return { ok: false as const };
  revalidatePath("/app", "layout");
  return { ok: true as const };
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
