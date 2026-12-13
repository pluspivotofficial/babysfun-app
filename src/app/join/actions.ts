"use server";
import { createClient } from "@/lib/supabase/server";
import { firstName } from "@/lib/parent/labels";

export type JoinResult = { ok: true; familyId: string; lastName: string; kids: string[]; school: string } | { ok: false; error: string };

const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

/** 招待コードで家族につながる（DB関数 join_family） */
export async function joinWithCode(raw: string): Promise<JoinResult> {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^(.{4})(.{4})$/, "$1-$2");
  if (!CODE_RE.test(code)) return { ok: false, error: "招待コードは「XXXX-XXXX」の8文字です（0・1・I・O は使いません）" };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "ログインが切れました。もう一度ログインしてください" };
  const { data: familyId, error } = await supabase.rpc("join_family", { p_code: code });
  if (error || !familyId) return { ok: false, error: /見つかりません/.test(error?.message ?? "") ? "招待コードが見つかりません。園から配られたコードを確かめてください" : "つなげられませんでした。時間をおいてもう一度お試しください" };
  const [{ data: fam }, { data: kids }] = await Promise.all([
    supabase.from("families").select("last_name,facility_id").eq("id", familyId).single(),
    supabase.from("children").select("name,call_name").eq("family_id", familyId).eq("active", true).order("birth_date"),
  ]);
  const { data: fac } = fam ? await supabase.from("facilities").select("name").eq("id", fam.facility_id).single() : { data: null };
  return { ok: true, familyId: familyId as string, lastName: fam?.last_name ?? "", school: fac?.name ?? "", kids: (kids ?? []).map((k) => k.call_name || firstName(k)) };
}
